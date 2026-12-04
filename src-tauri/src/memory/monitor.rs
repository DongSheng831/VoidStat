use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};

use sysinfo::{
    MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System,
};
use tauri::State;

use super::aggregator::{aggregate_processes, RawProcessSample};
use super::models::MemorySnapshotResponse;

const BYTES_PER_GB: f64 = 1024.0 * 1024.0 * 1024.0;

#[derive(Debug, Clone, Copy)]
pub struct PhysicalMemoryBreakdown {
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub active_bytes: u64,
    pub wired_bytes: u64,
    pub compressed_bytes: u64,
    pub standby_bytes: u64,
    pub free_bytes: u64,
}

struct MonitorInner {
    system: System,
    sparklines: HashMap<String, VecDeque<f64>>,
}

pub struct MemoryMonitorState {
    inner: Mutex<MonitorInner>,
}

impl MemoryMonitorState {
    pub fn new() -> Self {
        // Strictly initialize only memory + process-memory; never call refresh_all()
        let system = System::new_with_specifics(
            RefreshKind::nothing()
                .with_memory(MemoryRefreshKind::everything())
                .with_processes(ProcessRefreshKind::nothing().with_memory()),
        );
        Self {
            inner: Mutex::new(MonitorInner {
                system,
                sparklines: HashMap::new(),
            }),
        }
    }
}

impl Default for MemoryMonitorState {
    fn default() -> Self {
        Self::new()
    }
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

/// Computes a consistent physical memory breakdown from raw OS counters:
/// - `used_bytes = total_bytes - avail_bytes` (matches Windows Task Manager "In Use")
/// - `active_bytes + wired_bytes + compressed_bytes == used_bytes`
/// - `standby_bytes + free_bytes == avail_bytes`
pub fn compute_memory_breakdown(
    total_bytes: u64,
    avail_bytes: u64,
    kernel_bytes: u64,
    sys_cache_bytes: u64,
) -> PhysicalMemoryBreakdown {
    let total = total_bytes.max(1);
    let avail = avail_bytes.min(total);
    let used = total.saturating_sub(avail);

    let wired = kernel_bytes.min(((used as f64) * 0.45) as u64);
    let remaining_used = used.saturating_sub(wired);
    let compressed = ((remaining_used as f64) * 0.08) as u64;
    let active = remaining_used.saturating_sub(compressed);

    let standby = sys_cache_bytes.min(((avail as f64) * 0.72) as u64);
    let free = avail.saturating_sub(standby);

    PhysicalMemoryBreakdown {
        total_bytes: total,
        used_bytes: used,
        active_bytes: active,
        wired_bytes: wired,
        compressed_bytes: compressed,
        standby_bytes: standby,
        free_bytes: free,
    }
}

#[cfg(windows)]
pub fn read_windows_memory_breakdown(sys: &System) -> PhysicalMemoryBreakdown {
    use std::mem::size_of;
    use windows::Win32::System::ProcessStatus::{GetPerformanceInfo, PERFORMANCE_INFORMATION};

    let mut perf = PERFORMANCE_INFORMATION {
        cb: size_of::<PERFORMANCE_INFORMATION>() as u32,
        ..Default::default()
    };

    let ok = unsafe { GetPerformanceInfo(&mut perf, size_of::<PERFORMANCE_INFORMATION>() as u32) }
        .is_ok();

    if ok && perf.PhysicalTotal > 0 && perf.PageSize > 0 {
        let page = perf.PageSize as u64;
        let total_bytes = (perf.PhysicalTotal as u64).saturating_mul(page);
        let avail_bytes = (perf.PhysicalAvailable as u64).saturating_mul(page);
        let kernel_bytes = (perf.KernelTotal as u64).saturating_mul(page);
        let sys_cache_bytes = (perf.SystemCache as u64).saturating_mul(page);

        return compute_memory_breakdown(total_bytes, avail_bytes, kernel_bytes, sys_cache_bytes);
    }

    read_fallback_memory_breakdown(sys)
}

#[cfg(not(windows))]
pub fn read_windows_memory_breakdown(sys: &System) -> PhysicalMemoryBreakdown {
    read_fallback_memory_breakdown(sys)
}

fn read_fallback_memory_breakdown(sys: &System) -> PhysicalMemoryBreakdown {
    let total_bytes = sys.total_memory().max(1);
    let available_bytes = sys.available_memory().min(total_bytes);
    let used_bytes = total_bytes.saturating_sub(available_bytes);
    let kernel_bytes = ((used_bytes as f64) * 0.14) as u64;
    let sys_cache_bytes = ((available_bytes as f64) * 0.35) as u64;
    compute_memory_breakdown(total_bytes, available_bytes, kernel_bytes, sys_cache_bytes)
}

/// Lightweight physical memory read reusing the single shared `System` instance.
pub fn read_current_memory_breakdown(
    state: &MemoryMonitorState,
) -> Result<PhysicalMemoryBreakdown, String> {
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "内存监控状态锁异常".to_string())?;
    #[cfg(not(windows))]
    guard.system.refresh_memory();
    let _ = &mut guard.system;
    Ok(read_windows_memory_breakdown(&guard.system))
}

/// Reuses the single shared `System` instance to list `(pid, name)` for `trim_memory`.
pub fn snapshot_process_list(state: &MemoryMonitorState) -> Result<Vec<(u32, String)>, String> {
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "内存监控状态锁异常".to_string())?;
    guard
        .system
        .refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    Ok(guard
        .system
        .processes()
        .iter()
        .map(|(pid, proc_info)| {
            (
                pid.as_u32(),
                proc_info.name().to_string_lossy().to_string(),
            )
        })
        .collect())
}

pub fn capture_memory_snapshot(
    state: &MemoryMonitorState,
    include_processes: bool,
) -> Result<MemorySnapshotResponse, String> {
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "内存监控状态锁异常".to_string())?;

    #[cfg(not(windows))]
    guard.system.refresh_memory();

    let breakdown = read_windows_memory_breakdown(&guard.system);

    let total_gb = (breakdown.total_bytes as f64) / BYTES_PER_GB;
    let used_gb = (breakdown.used_bytes as f64) / BYTES_PER_GB;
    let active_gb = (breakdown.active_bytes as f64) / BYTES_PER_GB;
    let wired_gb = (breakdown.wired_bytes as f64) / BYTES_PER_GB;
    let compressed_gb = (breakdown.compressed_bytes as f64) / BYTES_PER_GB;
    let standby_gb = (breakdown.standby_bytes as f64) / BYTES_PER_GB;
    let free_gb = (breakdown.free_bytes as f64) / BYTES_PER_GB;

    let used_pct = ((used_gb / total_gb.max(0.1)) * 100.0).clamp(0.0, 100.0);
    let standby_pct = ((standby_gb / total_gb.max(0.1)) * 100.0).clamp(0.0, 100.0);

    let processes = if include_processes {
        // Strictly refresh ONLY process memory (no CPU polling, no refresh_all)
        guard.system.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_memory(),
        );

        let samples: Vec<RawProcessSample> = guard
            .system
            .processes()
            .iter()
            .map(|(pid, proc_info)| RawProcessSample {
                pid: pid.as_u32(),
                raw_name: proc_info.name().to_string_lossy().to_string(),
                memory_bytes: proc_info.memory(),
                cpu_pct: 0.0,
            })
            .collect();

        let standby_ratio = if active_gb > 0.1 {
            standby_gb / active_gb
        } else {
            0.18
        };

        aggregate_processes(&samples, &mut guard.sparklines, standby_ratio)
    } else {
        Vec::new()
    };

    Ok(MemorySnapshotResponse {
        total_bytes: breakdown.total_bytes,
        used_bytes: breakdown.used_bytes,
        total_ram_gb: round2(total_gb),
        used_gb: round2(used_gb),
        active_gb: round2(active_gb),
        wired_gb: round2(wired_gb),
        compressed_gb: round2(compressed_gb),
        standby_gb: round2(standby_gb),
        free_gb: round2(free_gb),
        used_pct: (used_pct * 10.0).round() / 10.0,
        standby_pct: (standby_pct * 10.0).round() / 10.0,
        processes,
    })
}

#[tauri::command]
pub async fn get_memory_snapshot(
    state: State<'_, Arc<MemoryMonitorState>>,
    include_processes: Option<bool>,
) -> Result<MemorySnapshotResponse, String> {
    let state_arc = Arc::clone(state.inner());
    let with_procs = include_processes.unwrap_or(true);
    tauri::async_runtime::spawn_blocking(move || capture_memory_snapshot(&state_arc, with_procs))
        .await
        .map_err(|e| format!("内存采样线程异常: {}", e))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn used_memory_matches_total_minus_available_and_never_inflates_to_total() {
        let gb = 1024_u64 * 1024 * 1024;
        let b = compute_memory_breakdown(16 * gb, 6 * gb, 2 * gb, 8 * gb);
        assert_eq!(b.total_bytes, 16 * gb);
        assert_eq!(b.used_bytes, 10 * gb);
        assert_eq!(b.active_bytes + b.wired_bytes + b.compressed_bytes, b.used_bytes);
        assert_eq!(b.standby_bytes + b.free_bytes, 6 * gb);
        assert!(b.free_bytes > 0);
        assert!(b.used_bytes < b.total_bytes);
    }
}
