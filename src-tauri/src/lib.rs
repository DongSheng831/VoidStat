use std::sync::Arc;
use tauri::WindowEvent;

mod disk;
mod memory;
mod tray;

#[tauri::command]
fn health_check() -> &'static str {
    "ok"
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let memory_state = Arc::new(memory::monitor::MemoryMonitorState::new());

    tauri::Builder::default()
        .manage(memory_state)
        .setup(|app| {
            tray::setup_tray_and_shortcuts(app)?;
            tray::show_main_window(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Hide main & hud windows to system tray instead of terminating;
                // exit cleanly via Tray -> "退出 VoidStat".
                if window.label() == "main" || window.label() == "hud" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            health_check,
            disk::volumes::list_volumes,
            disk::scanner::scan_volume,
            disk::scanner::scan_all_volumes,
            disk::purge::purge_items,
            memory::monitor::get_memory_snapshot,
            memory::trim::trim_memory,
            tray::toggle_mini_hud,
            tray::hide_mini_hud,
            tray::focus_main_drive,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
