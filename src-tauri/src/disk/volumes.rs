use std::collections::HashSet;
use sysinfo::{DiskKind, Disks};

use super::models::VolumeInfo;

const BYTES_PER_GB: f64 = 1024.0 * 1024.0 * 1024.0;

fn extract_volume_id(mount_point: &str, fallback_index: usize) -> String {
    let trimmed = mount_point.trim();
    if trimmed.len() >= 2 && trimmed.as_bytes()[1] == b':' {
        return trimmed[..1].to_ascii_uppercase();
    }
    if trimmed == "/" {
        return "ROOT".to_string();
    }
    format!("V{}", fallback_index + 1)
}

fn classify_volume(
    kind: DiskKind,
    is_removable: bool,
    file_system: &str,
    mount_point: &str,
) -> (&'static str, &'static str) {
    let fs_upper = file_system.to_ascii_uppercase();
    let is_network = mount_point.starts_with("\\\\")
        || fs_upper.contains("SMB")
        || fs_upper.contains("CIFS")
        || fs_upper.contains("NFS")
        || fs_upper.contains("WEBDAV")
        || fs_upper.contains("NETWORK")
        || fs_upper.contains("MRXSMB");

    if is_network {
        return ("Network", "NAS");
    }
    if is_removable {
        return ("Removable", "USB");
    }
    match kind {
        DiskKind::SSD => ("SSD", "NVMe"),
        DiskKind::HDD => ("HDD", "HDD"),
        DiskKind::Unknown(_) => ("Unknown", "SATA SSD"),
    }
}

pub fn list_volumes_sync() -> Vec<VolumeInfo> {
    let disks = Disks::new_with_refreshed_list();
    let mut seen_ids = HashSet::new();
    let mut volumes = Vec::new();

    for (idx, disk) in disks.iter().enumerate() {
        let mount_point = disk.mount_point().to_string_lossy().to_string();
        if mount_point.is_empty() {
            continue;
        }

        let total_bytes = disk.total_space();
        if total_bytes == 0 {
            continue;
        }

        let available_bytes = disk.available_space();
        let used_bytes = total_bytes.saturating_sub(available_bytes);

        let mut id = extract_volume_id(&mount_point, idx);
        if !seen_ids.insert(id.clone()) {
            id = format!("{}_{}", id, idx);
            seen_ids.insert(id.clone());
        }

        let label = if mount_point.len() >= 2 && mount_point.as_bytes()[1] == b':' {
            format!("{}:\\", &mount_point[..1].to_ascii_uppercase())
        } else {
            mount_point.clone()
        };

        let file_system = {
            let fs = disk.file_system().to_string_lossy().trim().to_string();
            if fs.is_empty() {
                "NTFS".to_string()
            } else {
                fs
            }
        };

        let is_removable = disk.is_removable();
        let (media_type, drive_type) =
            classify_volume(disk.kind(), is_removable, &file_system, &mount_point);

        let raw_name = disk.name().to_string_lossy().trim().to_string();
        let name = if !raw_name.is_empty() {
            raw_name
        } else if id == "C" {
            "系统盘".to_string()
        } else if media_type == "Network" {
            "网络驱动器".to_string()
        } else if is_removable {
            "可移动磁盘".to_string()
        } else {
            "本地磁盘".to_string()
        };

        let hardware = format!("{} · {}", media_type, file_system);
        let capacity_gb = (total_bytes as f64) / BYTES_PER_GB;
        let used_gb = (used_bytes as f64) / BYTES_PER_GB;

        volumes.push(VolumeInfo {
            id,
            label,
            name,
            file_system,
            media_type: media_type.to_string(),
            hardware,
            drive_type: drive_type.to_string(),
            total_bytes,
            used_bytes,
            available_bytes,
            capacity_gb,
            used_gb,
            removable: is_removable || media_type == "Network",
            mount_point,
        });
    }

    volumes.sort_by(|a, b| a.id.cmp(&b.id));
    volumes
}

#[tauri::command]
pub async fn list_volumes() -> Result<Vec<VolumeInfo>, String> {
    tauri::async_runtime::spawn_blocking(list_volumes_sync)
        .await
        .map_err(|e| format!("Failed to enumerate volumes: {}", e))
}
