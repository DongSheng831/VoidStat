use tauri::AppHandle;

#[cfg(windows)]
mod imp {
    use std::thread;
    use tauri::AppHandle;
    use windows::core::w;
    use windows::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE, WAIT_OBJECT_0,
    };
    use windows::Win32::System::Threading::{
        CreateEventW, CreateMutexW, OpenEventW, SetEvent, WaitForSingleObject,
        EVENT_MODIFY_STATE, INFINITE,
    };

    use crate::tray;

    /// Raw Win32 handle wrapper safe to send to our dedicated wake-up listener thread.
    struct SendHandle(isize);

    impl SendHandle {
        fn new(handle: HANDLE) -> Self {
            Self(handle.0 as isize)
        }

        fn as_handle(&self) -> HANDLE {
            HANDLE(self.0 as *mut core::ffi::c_void)
        }
    }

    /// Holds the process-wide Windows Named Mutex for the lifetime of the primary instance.
    pub struct SingleInstanceGuard {
        mutex_handle: isize,
        activate_event: isize,
    }

    impl Drop for SingleInstanceGuard {
        fn drop(&mut self) {
            unsafe {
                if self.activate_event != 0 {
                    let _ = CloseHandle(HANDLE(self.activate_event as *mut core::ffi::c_void));
                }
                if self.mutex_handle != 0 {
                    let _ = CloseHandle(HANDLE(self.mutex_handle as *mut core::ffi::c_void));
                }
            }
        }
    }

    /// Acquires the Windows single-instance Named Mutex.
    ///
    /// - Returns `Some(SingleInstanceGuard)` if this is the first (primary) instance.
    /// - If another instance is already running, signals its named wake-up event so
    ///   the existing window pops to the foreground (even from the system tray), then
    ///   returns `None` so the duplicate process exits immediately.
    pub fn acquire_or_activate_existing() -> Option<SingleInstanceGuard> {
        unsafe {
            let mutex = match CreateMutexW(
                None,
                false,
                w!("Local\\com.voidstat.app.single-instance-mutex"),
            ) {
                Ok(handle) => handle,
                Err(_) => {
                    // Fail open rather than blocking launch if OS refuses mutex creation.
                    return Some(SingleInstanceGuard {
                        mutex_handle: 0,
                        activate_event: 0,
                    });
                }
            };

            if GetLastError() == ERROR_ALREADY_EXISTS {
                // Signal the primary instance to restore & focus its main window.
                if let Ok(event) = OpenEventW(
                    EVENT_MODIFY_STATE,
                    false,
                    w!("Local\\com.voidstat.app.activate-event"),
                ) {
                    let _ = SetEvent(event);
                    let _ = CloseHandle(event);
                }
                let _ = CloseHandle(mutex);
                return None;
            }

            // Create an auto-reset event that duplicate launches can signal to wake us up.
            let activate_event = CreateEventW(
                None,
                false,
                false,
                w!("Local\\com.voidstat.app.activate-event"),
            )
            .map(|h| h.0 as isize)
            .unwrap_or(0);

            Some(SingleInstanceGuard {
                mutex_handle: mutex.0 as isize,
                activate_event,
            })
        }
    }

    /// Spawns a zero-CPU blocking listener thread that restores and focuses the main
    /// window whenever a second instance signals the named activation event.
    pub fn spawn_activation_listener(guard: &SingleInstanceGuard, app_handle: AppHandle) {
        if guard.activate_event == 0 {
            return;
        }

        let send_event = SendHandle::new(HANDLE(guard.activate_event as *mut core::ffi::c_void));
        let _ = thread::Builder::new()
            .name("voidstat-single-instance".to_string())
            .spawn(move || {
                let event = send_event.as_handle();
                loop {
                    let wait_res = unsafe { WaitForSingleObject(event, INFINITE) };
                    if wait_res == WAIT_OBJECT_0 {
                        tray::show_main_window(&app_handle);
                    } else {
                        break;
                    }
                }
            });
    }
}

#[cfg(not(windows))]
mod imp {
    use tauri::AppHandle;

    pub struct SingleInstanceGuard;

    pub fn acquire_or_activate_existing() -> Option<SingleInstanceGuard> {
        Some(SingleInstanceGuard)
    }

    pub fn spawn_activation_listener(_guard: &SingleInstanceGuard, _app_handle: AppHandle) {}
}

pub use imp::SingleInstanceGuard;

pub fn acquire_or_activate_existing() -> Option<SingleInstanceGuard> {
    imp::acquire_or_activate_existing()
}

pub fn spawn_activation_listener(guard: &SingleInstanceGuard, app_handle: AppHandle) {
    imp::spawn_activation_listener(guard, app_handle);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn duplicate_acquire_is_blocked_while_guard_is_held() {
        let first = acquire_or_activate_existing();
        assert!(first.is_some(), "first instance should acquire mutex");

        let second = acquire_or_activate_existing();
        assert!(
            second.is_none(),
            "second instance should be blocked while first holds mutex"
        );

        drop(first);

        let after_drop = acquire_or_activate_existing();
        assert!(
            after_drop.is_some(),
            "mutex should be acquirable again after first instance exits"
        );
    }
}
