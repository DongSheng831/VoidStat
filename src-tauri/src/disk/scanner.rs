use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};

use super::models::{ScanProgressPayload, ScanVolumeResult};
use super::tree::{DirAccumulator, TreeBuildConfig};
use super::volumes::list_volumes_sync;

pub const EVENT_SCAN_PROGRESS: &str = "voidstat://scan-progress";
pub const EVENT_VOLUME_SCANNED: &str = "voidstat://volume-scanned";

const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(250);

const SKIPPED_SYSTEM_DIRS: &[&str] = &[
    "$recycle.bin",
    "system volume information",
    "config.msi",
    "recovery",
];

#[cfg(windows)]
fn apply_below_normal_cpu_priority() {
    use windows::Win32::System::Threading::{
        GetCurrentThread, SetThreadPriority, THREAD_PRIORITY_BELOW_NORMAL,
    };
    unsafe {
        // Lower CPU scheduling priority so foreground apps & games never stutter,
        // WITHOUT using THREAD_MODE_BACKGROUND_BEGIN (which throttles Windows disk I/O
        // to IoPriorityVeryLow and makes SSD scans 10x-30x slower).
        let _ = SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
    }
}

#[cfg(not(windows))]
fn apply_below_normal_cpu_priority() {}

fn build_scan_pool() -> Result<Arc<rayon::ThreadPool>, String> {
    let logical_cpus = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);
    // 4-8 threads saturate NVMe/SATA directory metadata queues without saturating CPU
    let num_threads = (logical_cpus / 2).clamp(4, 8);

    rayon::ThreadPoolBuilder::new()
        .num_threads(num_threads)
        .thread_name(|i| format!("voidstat-scan-{}", i))
        .start_handler(|_| apply_below_normal_cpu_priority())
        .build()
        .map(Arc::new)
        .map_err(|e| format!("无法初始化扫描线程池: {}", e))
}

fn should_skip_system_dir_name(name: &str) -> bool {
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

struct ProgressTracker<'a> {
    app: &'a AppHandle,
    root_path: &'a str,
    emit_volume_id: &'a str,
    prior_files: u64,
    prior_bytes: u64,
    completed_volumes: usize,
    total_volumes: usize,
    denom_bytes: u64,
    scanned_files: AtomicU64,
    scanned_bytes: AtomicU64,
    last_emit: Mutex<Instant>,
}

impl<'a> ProgressTracker<'a> {
    fn record_dir_batch(&self, files: u64, bytes: u64) {
        if files == 0 && bytes == 0 {
            return;
        }
        let local_files = self.scanned_files.fetch_add(files, Ordering::Relaxed) + files;
        let local_bytes = self.scanned_bytes.fetch_add(bytes, Ordering::Relaxed) + bytes;

        // Try-lock avoids any contention between worker threads; only one thread emits per 250ms
        if let Ok(mut guard) = self.last_emit.try_lock() {
            if guard.elapsed() >= PROGRESS_EMIT_INTERVAL {
                *guard = Instant::now();
                drop(guard);

                let total_files = self.prior_files.saturating_add(local_files);
                let total_bytes = self.prior_bytes.saturating_add(local_bytes);
                let prog = estimate_progress(total_bytes, self.denom_bytes, total_files);

                let _ = self.app.emit(
                    EVENT_SCAN_PROGRESS,
                    ScanProgressPayload {
                        volume_id: self.emit_volume_id.to_string(),
                        root_path: self.root_path.to_string(),
                        scanned_files: total_files,
                        scanned_bytes: total_bytes,
                        completed_volumes: self.completed_volumes,
                        total_volumes: self.total_volumes,
                        progress: prog,
                        done: false,
                    },
                );
            }
        }
    }
}

#[cfg(windows)]
mod win_fast_scan {
    use rayon::prelude::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{
        FindClose, FindExInfoBasic, FindExSearchNameMatch, FindFirstFileExW, FindNextFileW,
        FILE_ATTRIBUTE_DIRECTORY, FILE_ATTRIBUTE_REPARSE_POINT, FIND_FIRST_EX_LARGE_FETCH,
        WIN32_FIND_DATAW,
    };

    use super::{should_skip_system_dir_name, ProgressTracker};
    use crate::disk::tree::{DirAccumulator, TreeBuildConfig};

    const ATTR_DIR: u32 = FILE_ATTRIBUTE_DIRECTORY.0;
    const ATTR_REPARSE: u32 = FILE_ATTRIBUTE_REPARSE_POINT.0;

    /// Converts a path like `C:\` or `\\server\share` to an extended-length UTF-16 prefix
    /// (`\\?\C:` or `\\?\UNC\server\share`) WITHOUT trailing backslash, supporting paths > 260 chars.
    pub fn to_extended_utf16_no_trailing_sep(root_path: &str) -> Vec<u16> {
        let trimmed = root_path.trim().replace('/', "\\");
        let no_trail = trimmed.trim_end_matches('\\');

        let extended = if no_trail.starts_with(r"\\?\") {
            no_trail.to_string()
        } else if let Some(unc_rest) = no_trail.strip_prefix(r"\\") {
            format!(r"\\?\UNC\{}", unc_rest)
        } else {
            format!(r"\\?\{}", no_trail)
        };

        OsStr::new(&extended).encode_wide().collect()
    }

    #[inline]
    fn make_search_pattern(dir_no_sep: &[u16]) -> Vec<u16> {
        let mut buf = Vec::with_capacity(dir_no_sep.len() + 3);
        buf.extend_from_slice(dir_no_sep);
        buf.push(b'\\' as u16);
        buf.push(b'*' as u16);
        buf.push(0);
        buf
    }

    #[inline]
    fn join_child_utf16(dir_no_sep: &[u16], child_name: &[u16]) -> Vec<u16> {
        let mut buf = Vec::with_capacity(dir_no_sep.len() + 1 + child_name.len());
        buf.extend_from_slice(dir_no_sep);
        buf.push(b'\\' as u16);
        buf.extend_from_slice(child_name);
        buf
    }

    #[inline]
    fn wide_name_slice(raw: &[u16; 260]) -> &[u16] {
        let len = raw.iter().position(|&c| c == 0).unwrap_or(raw.len());
        &raw[..len]
    }

    #[inline]
    fn is_dot_or_dotdot(name: &[u16]) -> bool {
        (name.len() == 1 && name[0] == b'.' as u16)
            || (name.len() == 2 && name[0] == b'.' as u16 && name[1] == b'.' as u16)
    }

    /// Ultra-fast zero-String-allocation recursive byte summation for directories deeper than
    /// `max_depth`. Uses `FindFirstFileExW(FindExInfoBasic, FIND_FIRST_EX_LARGE_FETCH)` with
    /// zero per-file `stat` syscalls.
    fn sum_deep_dir_fast(dir_no_sep: &[u16], tracker: &ProgressTracker<'_>) -> u64 {
        let pattern = make_search_pattern(dir_no_sep);
        let mut find_data = WIN32_FIND_DATAW::default();

        let handle = match unsafe {
            FindFirstFileExW(
                PCWSTR::from_raw(pattern.as_ptr()),
                FindExInfoBasic,
                (&mut find_data as *mut WIN32_FIND_DATAW).cast(),
                FindExSearchNameMatch,
                None,
                FIND_FIRST_EX_LARGE_FETCH,
            )
        } {
            Ok(h) => h,
            Err(_) => return 0,
        };

        let mut local_files: u64 = 0;
        let mut local_bytes: u64 = 0;
        let mut subdirs: Vec<Vec<u16>> = Vec::new();

        loop {
            let name_u16 = wide_name_slice(&find_data.cFileName);
            if !is_dot_or_dotdot(name_u16) {
                let attrs = find_data.dwFileAttributes;
                if (attrs & ATTR_REPARSE) == 0 {
                    if (attrs & ATTR_DIR) != 0 {
                        subdirs.push(join_child_utf16(dir_no_sep, name_u16));
                    } else {
                        let size =
                            ((find_data.nFileSizeHigh as u64) << 32) | (find_data.nFileSizeLow as u64);
                        local_files += 1;
                        local_bytes = local_bytes.saturating_add(size);
                    }
                }
            }

            if unsafe { FindNextFileW(handle, &mut find_data) }.is_err() {
                break;
            }
        }

        let _ = unsafe { FindClose(handle) };
        tracker.record_dir_batch(local_files, local_bytes);

        let sub_bytes: u64 = if subdirs.len() >= 4 {
            subdirs
                .par_iter()
                .map(|sub| sum_deep_dir_fast(sub, tracker))
                .sum()
        } else {
            subdirs
                .iter()
                .map(|sub| sum_deep_dir_fast(sub, tracker))
                .sum()
        };

        local_bytes.saturating_add(sub_bytes)
    }

    /// Parallel directory scanner using `FindFirstFileExW(FindExInfoBasic, FIND_FIRST_EX_LARGE_FETCH)`.
    /// Builds `DirAccumulator` directly in-place with zero `strip_prefix` and zero per-file `stat` calls.
    pub fn scan_dir_parallel(
        dir_no_sep: &[u16],
        depth: usize,
        config: &TreeBuildConfig,
        tracker: &ProgressTracker<'_>,
    ) -> DirAccumulator {
        let mut acc = DirAccumulator::default();
        let pattern = make_search_pattern(dir_no_sep);
        let mut find_data = WIN32_FIND_DATAW::default();

        let handle = match unsafe {
            FindFirstFileExW(
                PCWSTR::from_raw(pattern.as_ptr()),
                FindExInfoBasic,
                (&mut find_data as *mut WIN32_FIND_DATAW).cast(),
                FindExSearchNameMatch,
                None,
                FIND_FIRST_EX_LARGE_FETCH,
            )
        } {
            Ok(h) => h,
            Err(_) => return acc,
        };

        let mut local_files: u64 = 0;
        let mut local_bytes: u64 = 0;
        let mut subdirs: Vec<(String, Vec<u16>)> = Vec::new();
        let mut deep_subdirs: Vec<Vec<u16>> = Vec::new();
        let next_is_deep = depth >= config.max_depth;

        loop {
            let name_u16 = wide_name_slice(&find_data.cFileName);
            if !is_dot_or_dotdot(name_u16) {
                let attrs = find_data.dwFileAttributes;
                if (attrs & ATTR_REPARSE) == 0 {
                    if (attrs & ATTR_DIR) != 0 {
                        if next_is_deep {
                            // At max_depth, only check root-level skipped names if depth == 0
                            deep_subdirs.push(join_child_utf16(dir_no_sep, name_u16));
                        } else {
                            let name_str = String::from_utf16_lossy(name_u16);
                            if !(depth <= 1 && should_skip_system_dir_name(&name_str)) {
                                subdirs.push((name_str, join_child_utf16(dir_no_sep, name_u16)));
                            }
                        }
                    } else {
                        let size =
                            ((find_data.nFileSizeHigh as u64) << 32) | (find_data.nFileSizeLow as u64);
                        local_files += 1;
                        local_bytes = local_bytes.saturating_add(size);
                        if size > 0 {
                            acc.insert_direct_file_lazy(size, config.max_children_per_dir, || {
                                String::from_utf16_lossy(name_u16)
                            });
                        }
                    }
                }
            }

            if unsafe { FindNextFileW(handle, &mut find_data) }.is_err() {
                break;
            }
        }

        let _ = unsafe { FindClose(handle) };
        tracker.record_dir_batch(local_files, local_bytes);

        if !deep_subdirs.is_empty() {
            let deep_bytes: u64 = if deep_subdirs.len() >= 2 {
                deep_subdirs
                    .par_iter()
                    .map(|sub| sum_deep_dir_fast(sub, tracker))
                    .sum()
            } else {
                deep_subdirs
                    .iter()
                    .map(|sub| sum_deep_dir_fast(sub, tracker))
                    .sum()
            };
            acc.other_small_bytes = acc.other_small_bytes.saturating_add(deep_bytes);
        }

        if !subdirs.is_empty() {
            let scanned_subs: Vec<(String, DirAccumulator)> = if subdirs.len() >= 2 && depth <= 3 {
                subdirs
                    .into_par_iter()
                    .map(|(name, sub_path)| {
                        let sub_acc = scan_dir_parallel(&sub_path, depth + 1, config, tracker);
                        (name, sub_acc)
                    })
                    .collect()
            } else {
                subdirs
                    .into_iter()
                    .map(|(name, sub_path)| {
                        let sub_acc = scan_dir_parallel(&sub_path, depth + 1, config, tracker);
                        (name, sub_acc)
                    })
                    .collect()
            };

            acc.subdirs.reserve(scanned_subs.len());
            for (name, sub_acc) in scanned_subs {
                acc.subdirs.insert(name, sub_acc);
            }
        }

        acc
    }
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
) -> ScanVolumeResult {
    let denom_bytes = if total_expected_bytes > 0 {
        total_expected_bytes
    } else {
        expected_used_bytes
    };

    let tracker = ProgressTracker {
        app,
        root_path,
        emit_volume_id,
        prior_files,
        prior_bytes,
        completed_volumes,
        total_volumes,
        denom_bytes,
        scanned_files: AtomicU64::new(0),
        scanned_bytes: AtomicU64::new(0),
        last_emit: Mutex::new(Instant::now()),
    };

    #[cfg(windows)]
    let acc = {
        let root_utf16 = win_fast_scan::to_extended_utf16_no_trailing_sep(root_path);
        pool.install(|| win_fast_scan::scan_dir_parallel(&root_utf16, 0, config, &tracker))
    };

    #[cfg(not(windows))]
    let acc = {
        use jwalk::{Parallelism, WalkDir};
        use std::path::Component;

        let root = Path::new(root_path);
        let mut acc = DirAccumulator::default();
        let walker = WalkDir::new(root)
            .skip_hidden(false)
            .follow_links(false)
            .parallelism(Parallelism::RayonExistingPool {
                pool: Arc::clone(pool),
                busy_timeout: None,
            });

        for entry_res in walker {
            let Ok(entry) = entry_res else { continue };
            if entry.file_type().is_symlink() || !entry.file_type().is_file() {
                continue;
            }
            let Ok(meta) = entry.metadata() else { continue };
            let file_bytes = meta.len();
            tracker.record_dir_batch(1, file_bytes);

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
        }
        acc
    };

    let local_files = tracker.scanned_files.load(Ordering::Relaxed);
    let local_bytes = tracker.scanned_bytes.load(Ordering::Relaxed);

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
        apply_below_normal_cpu_priority();
        let pool = build_scan_pool()?;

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
        apply_below_normal_cpu_priority();
        let pool = build_scan_pool()?;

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
