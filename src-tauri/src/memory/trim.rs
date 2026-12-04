use std::sync::Arc;
use std::time::Duration;

use tauri::State;

use super::models::TrimMemoryResponse;
use super::monitor::{
    capture_memory_snapshot, read_current_memory_breakdown, snapshot_process_list,
    MemoryMonitorState,
};

const BYTES_PER_GB: f64 = 1024.0 * 1024.0 * 1024.0;

/// Critical Windows system processes whose working set must never be trimmed
/// to prevent desktop compositor, audio, or shell micro-stutters.
const PROTECTED_PROCESS_NAMES: &[&str] = &[
    "dwm.exe",
    "explorer.exe",
    "csrss.exe",
    "audiodg.exe",
    "system",
    "system idle process",
    "registry",
    "memory compression",
    "smss.exe",
    "wininit.exe",
    "winlogon.exe",
    "lsass.exe",
    "services.exe",
];

pub fn is_protected_trim_target(
    pid: u32,
    raw_name: &str,
    foreground_pid: Option<u32>,
    current_pid: u32,
) -> bool {
    if pid == 0 || pid == 4 || pid == current_pid {
        return true;
    }
    if foreground_pid == Some(pid) {
        return true;
    }
    let lower = raw_name.trim().to_ascii_lowercase();
    PROTECTED_PROCESS_NAMES.contains(&lower.as_str())
}

#[cfg(windows)]
fn get_foreground_pid() -> Option<u32> {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_invalid() {
            return None;
        }
        let mut pid: u32 = 0;
        let _ = GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid > 0 {
            Some(pid)
        } else {
            None
        }
    }
}

#[cfg(not(windows))]
fn get_foreground_pid() -> Option<u32> {
    None
}

#[cfg(windows)]
struct SafeHandle(windows::Win32::Foundation::HANDLE);

#[cfg(windows)]
impl Drop for SafeHandle {
    fn drop(&mut self) {
        use windows::Win32::Foundation::CloseHandle;
        if !self.0.is_invalid() {
            unsafe {
                let _ = CloseHandle(self.0);
            }
        }
    }
}

#[cfg(windows)]
fn read_process_ws_bytes(handle: windows::Win32::Foundation::HANDLE) -> u64 {
    use std::mem::size_of;
    use windows::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};

    let mut counters = PROCESS_MEMORY_COUNTERS {
        cb: size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        ..Default::default()
    };
    let ok = unsafe {
        GetProcessMemoryInfo(
            handle,
            &mut counters,
            size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        )
    }
    .is_ok();
    if ok {
        counters.WorkingSetSize as u64
    } else {
        0
    }
}

#[cfg(windows)]
fn trim_handle_working_set(handle: windows::Win32::Foundation::HANDLE) -> (bool, u64) {
    use windows::Win32::System::ProcessStatus::EmptyWorkingSet;
    use windows::Win32::System::Threading::SetProcessWorkingSetSize;

    let before_ws = read_process_ws_bytes(handle);
    let emptied = unsafe { EmptyWorkingSet(handle) }.is_ok();
    let trimmed = if emptied {
        true
    } else {
        unsafe { SetProcessWorkingSetSize(handle, usize::MAX, usize::MAX) }.is_ok()
    };

    if !trimmed {
        return (false, 0);
    }

    let after_ws = read_process_ws_bytes(handle);
    let delta = before_ws.saturating_sub(after_ws);
    (true, delta)
}

#[cfg(windows)]
fn trim_accessible_processes(
    processes: &[(u32, String)],
    foreground_pid: Option<u32>,
) -> (usize, usize, u64) {
    use windows::Win32::System::Threading::{
        GetCurrentProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA,
    };

    let current_pid = std::process::id();
    let mut trimmed_count = 0_usize;
    let mut skipped_count = 0_usize;
    let mut total_ws_reclaimed = 0_u64;

    for (pid, name) in processes {
        if is_protected_trim_target(*pid, name, foreground_pid, current_pid) {
            skipped_count += 1;
            continue;
        }
        let handle_res = unsafe {
            OpenProcess(
                PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION,
                false,
                *pid,
            )
        };
        match handle_res {
            Ok(raw_handle) if !raw_handle.is_invalid() => {
                let guard = SafeHandle(raw_handle);
                let (ok, delta) = trim_handle_working_set(guard.0);
                if ok {
                    trimmed_count += 1;
                    total_ws_reclaimed = total_ws_reclaimed.saturating_add(delta);
                } else {
                    skipped_count += 1;
                }
            }
            _ => {
                skipped_count += 1;
            }
        }
    }

    // Only trim self if VoidStat is not the active foreground window
    if foreground_pid != Some(current_pid) {
        let self_handle = unsafe { GetCurrentProcess() };
        let (ok, delta) = trim_handle_working_set(self_handle);
        if ok {
            trimmed_count += 1;
            total_ws_reclaimed = total_ws_reclaimed.saturating_add(delta);
        }
    } else {
        skipped_count += 1;
    }

    (trimmed_count, skipped_count, total_ws_reclaimed)
}

#[cfg(not(windows))]
fn trim_accessible_processes(
    processes: &[(u32, String)],
    _foreground_pid: Option<u32>,
) -> (usize, usize, u64) {
    (0, processes.len(), 0)
}

pub fn trim_memory_blocking(state: &MemoryMonitorState) -> Result<TrimMemoryResponse, String> {
    let before_breakdown = read_current_memory_breakdown(state)?;
    let before_used_bytes = before_breakdown.used_bytes;

    let process_list = snapshot_process_list(state)?;
    let foreground_pid = get_foreground_pid();

    let (trimmed_processes, skipped_processes, ws_reclaimed_bytes) =
        trim_accessible_processes(&process_list, foreground_pid);

    std::thread::sleep(Duration::from_millis(80));

    let after_breakdown = read_current_memory_breakdown(state)?;
    let after_used_bytes = after_breakdown.used_bytes;

    let system_delta = before_used_bytes.saturating_sub(after_used_bytes);
    let freed_bytes = system_delta.max(ws_reclaimed_bytes);
    let freed_gb = ((freed_bytes as f64) / BYTES_PER_GB * 100.0).round() / 100.0;

    let snapshot = capture_memory_snapshot(state, true)?;

    Ok(TrimMemoryResponse {
        freed_bytes,
        freed_gb,
        before_used_bytes,
        after_used_bytes,
        trimmed_processes,
        skipped_processes,
        snapshot,
    })
}

#[tauri::command]
pub async fn trim_memory(
    state: State<'_, Arc<MemoryMonitorState>>,
) -> Result<TrimMemoryResponse, String> {
    let state_arc = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || trim_memory_blocking(&state_arc))
        .await
        .map_err(|e| format!("内存瘦身线程异常: {}", e))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protects_critical_windows_system_processes_and_foreground_pid() {
        let current_pid = 9999;
        let fg_pid = Some(4321);

        for sys_proc in [
            "dwm.exe",
            "DWM.EXE",
            "explorer.exe",
            "csrss.exe",
            "audiodg.exe",
            "System",
            "Registry",
            "Memory Compression",
        ] {
            assert!(
                is_protected_trim_target(1234, sys_proc, fg_pid, current_pid),
                "expected '{}' to be protected",
                sys_proc
            );
        }

        // Protects PID 0, PID 4, self, and active foreground window PID
        assert!(is_protected_trim_target(0, "Idle", fg_pid, current_pid));
        assert!(is_protected_trim_target(4, "System", fg_pid, current_pid));
        assert!(is_protected_trim_target(current_pid, "voidstat.exe", fg_pid, current_pid));
        assert!(is_protected_trim_target(4321, "cyberpunk2077.exe", fg_pid, current_pid));

        // Allows background user applications
        assert!(!is_protected_trim_target(5555, "chrome.exe", fg_pid, current_pid));
        assert!(!is_protected_trim_target(6666, "Code.exe", fg_pid, current_pid));
    }
}
