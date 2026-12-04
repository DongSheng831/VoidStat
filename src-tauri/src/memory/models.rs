use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SubProcessInfo {
    pub pid: u32,
    pub name: String,
    #[serde(rename = "memGB")]
    pub mem_gb: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProcessGroup {
    pub id: String,
    pub name: String,
    pub count: usize,
    #[serde(rename = "activeGB")]
    pub active_gb: f64,
    #[serde(rename = "standbyGB")]
    pub standby_gb: f64,
    pub cpu_pct: f64,
    pub category: String,
    pub sparkline: Vec<f64>,
    pub subs: Vec<SubProcessInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemorySnapshotResponse {
    pub total_bytes: u64,
    pub used_bytes: u64,
    #[serde(rename = "totalRamGB")]
    pub total_ram_gb: f64,
    #[serde(rename = "usedGB")]
    pub used_gb: f64,
    #[serde(rename = "activeGB")]
    pub active_gb: f64,
    #[serde(rename = "wiredGB")]
    pub wired_gb: f64,
    #[serde(rename = "compressedGB")]
    pub compressed_gb: f64,
    #[serde(rename = "standbyGB")]
    pub standby_gb: f64,
    #[serde(rename = "freeGB")]
    pub free_gb: f64,
    pub used_pct: f64,
    pub standby_pct: f64,
    pub processes: Vec<ProcessGroup>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrimMemoryResponse {
    pub freed_bytes: u64,
    #[serde(rename = "freedGB")]
    pub freed_gb: f64,
    pub before_used_bytes: u64,
    pub after_used_bytes: u64,
    pub trimmed_processes: usize,
    pub skipped_processes: usize,
    pub snapshot: MemorySnapshotResponse,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayTrimEventPayload {
    pub freed_bytes: u64,
    #[serde(rename = "freedGB")]
    pub freed_gb: f64,
    pub trimmed_processes: usize,
}
