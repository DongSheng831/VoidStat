use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeInfo {
    pub id: String,
    pub label: String,
    pub name: String,
    pub file_system: String,
    pub media_type: String,
    pub hardware: String,
    pub drive_type: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    #[serde(rename = "capacityGB")]
    pub capacity_gb: f64,
    #[serde(rename = "usedGB")]
    pub used_gb: f64,
    pub removable: bool,
    pub mount_point: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn volume_info_serializes_capacity_gb_and_used_gb_camel_case() {
        let vol = VolumeInfo {
            id: "C".into(),
            label: "C:\\".into(),
            name: "系统盘".into(),
            file_system: "NTFS".into(),
            media_type: "SSD".into(),
            hardware: "SSD · NTFS".into(),
            drive_type: "NVMe".into(),
            total_bytes: 512 * 1024 * 1024 * 1024,
            used_bytes: 256 * 1024 * 1024 * 1024,
            available_bytes: 256 * 1024 * 1024 * 1024,
            capacity_gb: 512.0,
            used_gb: 256.0,
            removable: false,
            mount_point: "C:\\".into(),
        };
        let json = serde_json::to_value(&vol).expect("serialize VolumeInfo");
        assert_eq!(json["capacityGB"].as_f64(), Some(512.0));
        assert_eq!(json["usedGB"].as_f64(), Some(256.0));
        assert_eq!(json["totalBytes"].as_u64(), Some(512 * 1024 * 1024 * 1024));
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiskNode {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub node_type: String,
    pub category: String,
    #[serde(rename = "sizeGB", skip_serializing_if = "Option::is_none")]
    pub size_gb: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cleanable: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub blackhole_group: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clean_reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<DiskNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgressPayload {
    pub volume_id: String,
    pub root_path: String,
    pub scanned_files: u64,
    pub scanned_bytes: u64,
    pub completed_volumes: usize,
    pub total_volumes: usize,
    pub progress: u8,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanVolumeResult {
    pub volume_id: String,
    pub root_path: String,
    pub scanned_files: u64,
    pub scanned_bytes: u64,
    pub root: DiskNode,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PurgeFailure {
    pub path: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PurgeItemsResult {
    pub deleted_paths: Vec<String>,
    pub failed: Vec<PurgeFailure>,
    pub freed_bytes: u64,
    pub permanent: bool,
}
