use std::path::{Component, Path};
use std::sync::Arc;
use std::time::{Duration, Instant};

use jwalk::{Parallelism, WalkDir};
use tauri::{AppHandle, Emitter};

use super::models::{ScanProgressPayload, ScanVolumeResult};
use super::tree::{DirAccumulator, TreeBuildConfig};
use super::volumes::list_volumes_sync;

pub const EVENT_SCAN_PROGRESS: &str = "voidstat://scan-progress";
pub const EVENT_VOLUME_SCANNED: &str = "voidstat://volume-scanned";

const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(250);

#[cfg(windows)]
const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;

const SKIPPED_SYSTEM_DIRS: &[&str] = &[
    "$recycle.bin",
    "system volume information",
    "config.msi",
    "recovery",
];

#[cfg(windows)]
fn apply_background_thread_priority() {
    use windows::Win32::System::Threading::{
        GetCurrentThread, SetThreadPriority, THREAD_MODE_BACKGROUND_BEGIN,
    };
    unsafe {
        let _ = SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_BEGIN);
    }
}

#[cfg(not(windows))]
fn apply_background_thread_priority() {}

struct BackgroundPriorityGuard;

impl BackgroundPriorityGuard {
    fn enter() -> Self {
        apply_background_thread_priority();
        Self
    }
}

impl Drop for BackgroundPriorityGuard {
    fn drop(&mut self) {
        #[cfg(windows)]
        {
            use windows::Win32::System::Threading::{
                GetCurrentThread, SetThreadPriority, THREAD_MODE_BACKGROUND_END,
            };
            unsafe {
                let _ = SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_END);
            }
        }
    }
}

fn build_background_scan_pool() -> Result<Arc<rayon::ThreadPool>, String> {
    let logical_cpus = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);
    let num_threads = (logical_cpus / 2).clamp(2, 4);

    rayon::ThreadPoolBuilder::new()
        .num_threads(num_threads)
        .thread_name(|i| format!("voidstat-bg-scan-{}", i))
        .start_handler(|_| apply_background_thread_priority())
        .build()
        .map(Arc::new)
        .map_err(|e| format!("无法初始化后台低优先级扫描线程池: {}", e))
}

fn should_skip_dir_entry(name: &str, is_symlink: bool, is_reparse_point: bool) -> bool {
    if is_symlink || is_reparse_point {
        return true;
    }
    let lower = name.to_ascii_lowercase();
    SKIPPED_SYSTEM_DIRS.contains(&lower.as_str())
}

fn normalize_root_display(root_path: &str) -> (String, String) {
    let trimmed = root_path.trim();
    if trimmed.len() >= 2 && trimmed.as_bytes()[1] == b':' {
        let letter = trimmed[..1].to_ascii_uppercase();
        if trimmed.len() <= 3 {
            return (letter.clone(), format!("{}:\\", letter));
        }
        return (letter, trimmed.to_string());
    }
    let clean = trimmed.trim_end_matches(['\\', '/']);
    let name = Path::new(clean)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| trimmed.to_string());
    ("LOCAL".to_string(), name)
}

fn estimate_progress(scanned_bytes: u64, expected_bytes: u64, scanned_files: u64) -> u8 {
    if expected_bytes > 0 {
        let ratio = (scanned_bytes as f64 / expected_bytes as f64) * 98.0;
        return (ratio.round() as u8).clamp(2, 98);
    }
    let est = (1.0 - (-((scanned_files as f64) / 25_000.0)).exp()) * 92.0;
    (est.round() as u8).clamp(2, 95)
}

#[allow(clippy::too_many_arguments)]
fn scan_single_volume_blocking(
    app: &AppHandle,
    pool: &Arc<rayon::ThreadPool>,
    root_path: &str,
    volume_id: &str,
    root_display_name: &str,
    expected_used_bytes: u64,
    config: &TreeBuildConfig,
    prior_files: u64,
    prior_bytes: u64,
    completed_volumes: usize,
    total_volumes: usize,
    total_expected_bytes: u64,
    emit_volume_id: &str,
    last_emit: &mut Instant,
) -> ScanVolumeResult {
    let root = Path::new(root_path);
    let mut acc = DirAccumulator::default();
    let mut local_files: u64 = 0;
    let mut local_bytes: u64 = 0;

    let walker = WalkDir::new(root)
        .skip_hidden(false)
        .follow_links(false)
        .parallelism(Parallelism::RayonExistingPool {
            pool: Arc::clone(pool),
            busy_timeout: None,
        })
        .process_read_dir(|_depth, _path, _read_dir_state, children| {
            children.retain(|dir_entry_res| {
                let Ok(dir_entry) = dir_entry_res else {
                    return false;
                };
                let is_symlink = dir_entry.file_type.is_symlink();
                #[cfg(windows)]
                let is_reparse = {
                    use std::os::windows::fs::MetadataExt;
                    dir_entry
                        .metadata()
                        .map(|m| (m.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0)
                        .unwrap_or(false)
                };
                #[cfg(not(windows))]
                let is_reparse = false;

                let name = dir_entry.file_name.to_string_lossy();
                !should_skip_dir_entry(&name, is_symlink, is_reparse)
            });
        });

    for entry_res in walker {
        let entry = match entry_res {
            Ok(e) => e,
            Err(_) => continue,
        };

        if entry.file_type().is_symlink() || !entry.file_type().is_file() {
            continue;
        }

        let file_bytes = match entry.metadata() {
            Ok(meta) => meta.len(),
            Err(_) => continue,
        };

        local_files = local_files.saturating_add(1);
        local_bytes = local_bytes.saturating_add(file_bytes);

        if file_bytes > 0 {
            let entry_path = entry.path();
            if let Ok(rel_path) = entry_path.strip_prefix(root) {
                let comp_strings: Vec<String> = rel_path
                    .components()
                    .filter_map(|c| match c {
                        Component::Normal(os) => Some(os.to_string_lossy().to_string()),
                        _ => None,
                    })
                    .collect();
                if !comp_strings.is_empty() {
                    let comp_refs: Vec<&str> = comp_strings.iter().map(String::as_str).collect();
                    acc.insert_file(
                        &comp_refs,
                        file_bytes,
                        config.max_depth,
                        config.max_children_per_dir,
                    );
                }
            }
        }

        // Strict >= 250ms throttle; payload carries only scalar counts/bytes (no tree mid-scan)
        if local_files % 512 == 0 && last_emit.elapsed() >= PROGRESS_EMIT_INTERVAL {
            *last_emit = Instant::now();
            let total_files_so_far = prior_files.saturating_add(local_files);
            let total_bytes_so_far = prior_bytes.saturating_add(local_bytes);
            let denom = if total_expected_bytes > 0 {
                total_expected_bytes
            } else {
                expected_used_bytes
            };
            let prog = estimate_progress(total_bytes_so_far, denom, total_files_so_far);

            let _ = app.emit(
                EVENT_SCAN_PROGRESS,
                ScanProgressPayload {
                    volume_id: emit_volume_id.to_string(),
                    root_path: root_path.to_string(),
                    scanned_files: total_files_so_far,
                    scanned_bytes: total_bytes_so_far,
                    completed_volumes,
                    total_volumes,
                    progress: prog,
                    done: false,
                },
            );
        }
    }

    let root_node_id = format!("{}-root", volume_id.to_ascii_lowercase());
    let tree_root = acc.finalize(&root_node_id, root_display_name, config);

    ScanVolumeResult {
        volume_id: volume_id.to_string(),
        root_path: root_path.to_string(),
        scanned_files: local_files,
        scanned_bytes: local_bytes,
        root: tree_root,
    }
}

#[tauri::command]
pub async fn scan_volume(app: AppHandle, root_path: String) -> Result<ScanVolumeResult, String> {
    let trimmed = root_path.trim().to_string();
    if trimmed.is_empty() {
        return Err("扫描路径不能为空".to_string());
    }
    if !Path::new(&trimmed).exists() {
        return Err(format!("指定扫描路径不存在: {}", trimmed));
    }

    tauri::async_runtime::spawn_blocking(move || {
        let _bg_guard = BackgroundPriorityGuard::enter();
        let pool = build_background_scan_pool()?;

        let (volume_id, root_display) = normalize_root_display(&trimmed);
        let volumes = list_volumes_sync();
        let expected_used = volumes
            .iter()
            .find(|v| v.id.eq_ignore_ascii_case(&volume_id))
            .map(|v| v.used_bytes)
            .unwrap_or(0);

        let _ = app.emit(
            EVENT_SCAN_PROGRESS,
            ScanProgressPayload {
                volume_id: volume_id.clone(),
                root_path: trimmed.clone(),
                scanned_files: 0,
                scanned_bytes: 0,
                completed_volumes: 0,
                total_volumes: 1,
                progress: 2,
                done: false,
            },
        );

        let config = TreeBuildConfig::default();
        let mut last_emit = Instant::now();
        let result = scan_single_volume_blocking(
            &app,
            &pool,
            &trimmed,
            &volume_id,
            &root_display,
            expected_used,
            &config,
            0,
            0,
            0,
            1,
            expected_used,
            &volume_id,
            &mut last_emit,
        );

        let _ = app.emit(EVENT_VOLUME_SCANNED, &result);
        let _ = app.emit(
            EVENT_SCAN_PROGRESS,
            ScanProgressPayload {
                volume_id: result.volume_id.clone(),
                root_path: result.root_path.clone(),
                scanned_files: result.scanned_files,
                scanned_bytes: result.scanned_bytes,
                completed_volumes: 1,
                total_volumes: 1,
                progress: 100,
                done: true,
            },
        );

        Ok(result)
    })
    .await
    .map_err(|e| format!("扫描线程异常中断: {}", e))?
}

#[tauri::command]
pub async fn scan_all_volumes(app: AppHandle) -> Result<Vec<ScanVolumeResult>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _bg_guard = BackgroundPriorityGuard::enter();
        let pool = build_background_scan_pool()?;

        let volumes = list_volumes_sync();
        let total_volumes = volumes.len();
        if total_volumes == 0 {
            let _ = app.emit(
                EVENT_SCAN_PROGRESS,
                ScanProgressPayload {
                    volume_id: "ALL".to_string(),
                    root_path: "ALL".to_string(),
                    scanned_files: 0,
                    scanned_bytes: 0,
                    completed_volumes: 0,
                    total_volumes: 0,
                    progress: 100,
                    done: true,
                },
            );
            return Ok(Vec::new());
        }

        let total_expected_bytes: u64 = volumes.iter().map(|v| v.used_bytes).sum();
        let config = TreeBuildConfig::default();
        let mut results: Vec<ScanVolumeResult> = Vec::with_capacity(total_volumes);
        let mut total_files: u64 = 0;
        let mut total_bytes: u64 = 0;
        let mut last_emit = Instant::now();

        let _ = app.emit(
            EVENT_SCAN_PROGRESS,
            ScanProgressPayload {
                volume_id: "ALL".to_string(),
                root_path: "ALL".to_string(),
                scanned_files: 0,
                scanned_bytes: 0,
                completed_volumes: 0,
                total_volumes,
                progress: 2,
                done: false,
            },
        );

        // Sequential per-volume scanning prevents disk I/O thrashing across drives
        for (idx, vol) in volumes.iter().enumerate() {
            let result = scan_single_volume_blocking(
                &app,
                &pool,
                &vol.mount_point,
                &vol.id,
                &vol.label,
                vol.used_bytes,
                &config,
                total_files,
                total_bytes,
                idx,
                total_volumes,
                total_expected_bytes,
                &vol.id,
                &mut last_emit,
            );

            total_files = total_files.saturating_add(result.scanned_files);
            total_bytes = total_bytes.saturating_add(result.scanned_bytes);
            let done_now = idx + 1;

            let _ = app.emit(EVENT_VOLUME_SCANNED, &result);
            results.push(result);

            let prog = if done_now >= total_volumes {
                99
            } else {
                estimate_progress(total_bytes, total_expected_bytes, total_files)
            };
            last_emit = Instant::now();
            let _ = app.emit(
                EVENT_SCAN_PROGRESS,
                ScanProgressPayload {
                    volume_id: vol.id.clone(),
                    root_path: vol.mount_point.clone(),
                    scanned_files: total_files,
                    scanned_bytes: total_bytes,
                    completed_volumes: done_now,
                    total_volumes,
                    progress: prog,
                    done: false,
                },
            );
        }

        results.sort_by(|a, b| a.volume_id.cmp(&b.volume_id));

        let _ = app.emit(
            EVENT_SCAN_PROGRESS,
            ScanProgressPayload {
                volume_id: "ALL".to_string(),
                root_path: "ALL".to_string(),
                scanned_files: total_files,
                scanned_bytes: total_bytes,
                completed_volumes: total_volumes,
                total_volumes,
                progress: 100,
                done: true,
            },
        );

        Ok(results)
    })
    .await
    .map_err(|e| format!("顺序全盘扫描线程异常: {}", e))?
}
