use std::fs;
use std::path::{Path, PathBuf};

use jwalk::WalkDir;

use super::models::{PurgeFailure, PurgeItemsResult};
use super::safety::{deduplicate_nested_paths, validate_purge_path};

fn estimate_path_bytes(path: &Path) -> u64 {
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => return 0,
    };
    if meta.file_type().is_symlink() {
        return 0;
    }
    if meta.is_file() {
        return meta.len();
    }
    if meta.is_dir() {
        return WalkDir::new(path)
            .skip_hidden(false)
            .follow_links(false)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_type().is_file())
            .filter_map(|e| e.metadata().ok())
            .map(|m| m.len())
            .sum();
    }
    0
}

pub fn purge_items_sync(paths: Vec<String>, permanent: bool) -> PurgeItemsResult {
    let mut valid_paths: Vec<PathBuf> = Vec::with_capacity(paths.len());
    let mut failed: Vec<PurgeFailure> = Vec::new();

    for raw in paths {
        match validate_purge_path(&raw) {
            Ok(safe_path) => valid_paths.push(safe_path),
            Err(reason) => failed.push(PurgeFailure { path: raw, reason }),
        }
    }

    let deduped = deduplicate_nested_paths(valid_paths);
    let mut deleted_paths: Vec<String> = Vec::new();
    let mut freed_bytes: u64 = 0;

    for path in deduped {
        let display = path.to_string_lossy().to_string();
        let meta = match fs::symlink_metadata(&path) {
            Ok(m) => m,
            Err(_) => {
                failed.push(PurgeFailure {
                    path: display,
                    reason: "目标路径不存在或无访问权限".to_string(),
                });
                continue;
            }
        };

        let bytes = estimate_path_bytes(&path);

        let op_res = if permanent {
            if meta.is_dir() && !meta.file_type().is_symlink() {
                fs::remove_dir_all(&path).map_err(|e| e.to_string())
            } else {
                fs::remove_file(&path).map_err(|e| e.to_string())
            }
        } else {
            trash::delete(&path).map_err(|e| format!("移入回收站失败: {}", e))
        };

        match op_res {
            Ok(()) => {
                freed_bytes = freed_bytes.saturating_add(bytes);
                deleted_paths.push(display);
            }
            Err(reason) => {
                failed.push(PurgeFailure {
                    path: display,
                    reason,
                });
            }
        }
    }

    PurgeItemsResult {
        deleted_paths,
        failed,
        freed_bytes,
        permanent,
    }
}

#[tauri::command]
pub async fn purge_items(
    paths: Vec<String>,
    permanent: Option<bool>,
) -> Result<PurgeItemsResult, String> {
    let is_permanent = permanent.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || purge_items_sync(paths, is_permanent))
        .await
        .map_err(|e| format!("清理任务执行异常: {}", e))
}
