use std::sync::Arc;

use tauri::{
    image::Image,
    menu::{MenuBuilder, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, Emitter, Manager,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::memory::{
    models::TrayTrimEventPayload, monitor::MemoryMonitorState, trim::trim_memory_blocking,
};

pub const EVENT_TRAY_TRIM_RESULT: &str = "voidstat://tray-trim-result";
pub const EVENT_HUD_REFRESH: &str = "voidstat://hud-refresh";
pub const EVENT_HUD_SELECT_DRIVE: &str = "voidstat://hud-select-drive";

/// Distance from point (px, py) to segment (ax, ay)-(bx, by).
fn dist_to_segment(px: f32, py: f32, ax: f32, ay: f32, bx: f32, by: f32) -> f32 {
    let vx = bx - ax;
    let vy = by - ay;
    let wx = px - ax;
    let wy = py - ay;
    let len_sq = vx * vx + vy * vy;
    if len_sq <= 1e-6 {
        return ((px - ax).powi(2) + (py - ay).powi(2)).sqrt();
    }
    let t = ((wx * vx + wy * vy) / len_sq).clamp(0.0, 1.0);
    let proj_x = ax + t * vx;
    let proj_y = ay + t * vy;
    ((px - proj_x).powi(2) + (py - proj_y).powi(2)).sqrt()
}

/// Generates a crisp 32x32 minimal geometric wireframe hexagon + cyan core icon
/// matching VoidStat's OLED top-bar SVG logo.
fn build_wireframe_tray_icon() -> Image<'static> {
    let size = 32_usize;
    let mut rgba = vec![0_u8; size * size * 4];
    let cx = (size as f32 - 1.0) * 0.5;
    let cy = (size as f32 - 1.0) * 0.5;

    // Regular hexagon vertices (pointy top, matching points="12,2 21,7 21,17 12,22 3,17 3,7")
    let r_hex = 13.0_f32;
    let mut verts = [(0.0_f32, 0.0_f32); 6];
    for (i, v) in verts.iter_mut().enumerate() {
        let angle = -std::f32::consts::FRAC_PI_2 + (i as f32) * (std::f32::consts::PI / 3.0);
        *v = (cx + r_hex * angle.cos(), cy + r_hex * angle.sin());
    }

    let r_inner = 5.0_f32;
    let stroke_half = 0.95_f32;

    for y in 0..size {
        for x in 0..size {
            let px = x as f32;
            let py = y as f32;

            // Minimum distance to hexagon edges
            let mut hex_dist = f32::MAX;
            for i in 0..6 {
                let (ax, ay) = verts[i];
                let (bx, by) = verts[(i + 1) % 6];
                let d = dist_to_segment(px, py, ax, ay, bx, by);
                if d < hex_dist {
                    hex_dist = d;
                }
            }

            // Distance to inner cyan circle
            let dist_center = ((px - cx).powi(2) + (py - cy).powi(2)).sqrt();
            let ring_dist = (dist_center - r_inner).abs();

            let hex_alpha = (1.0 - (hex_dist - stroke_half).max(0.0)).clamp(0.0, 1.0);
            let ring_alpha = (1.0 - (ring_dist - stroke_half).max(0.0)).clamp(0.0, 1.0);

            let idx = (y * size + x) * 4;
            if ring_alpha > 0.02 && ring_alpha >= hex_alpha {
                // OLED Cyan #22D3EE
                rgba[idx] = 34;
                rgba[idx + 1] = 211;
                rgba[idx + 2] = 238;
                rgba[idx + 3] = (ring_alpha * 255.0).round() as u8;
            } else if hex_alpha > 0.02 {
                // Crisp white wireframe #FFFFFF
                rgba[idx] = 255;
                rgba[idx + 1] = 255;
                rgba[idx + 2] = 255;
                rgba[idx + 3] = (hex_alpha * 255.0).round() as u8;
            }
        }
    }

    Image::new_owned(rgba, size as u32, size as u32)
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub fn toggle_hud_window(app: &AppHandle) {
    if let Some(hud) = app.get_webview_window("hud") {
        let visible = hud.is_visible().unwrap_or(false);
        if visible {
            let _ = hud.hide();
        } else {
            let _ = hud.center();
            let _ = hud.show();
            let _ = hud.set_focus();
            let _ = app.emit(EVENT_HUD_REFRESH, ());
        }
    }
}

#[tauri::command]
pub fn toggle_mini_hud(app: AppHandle) {
    toggle_hud_window(&app);
}

#[tauri::command]
pub fn hide_mini_hud(app: AppHandle) {
    if let Some(hud) = app.get_webview_window("hud") {
        let _ = hud.hide();
    }
}

#[tauri::command]
pub fn focus_main_drive(app: AppHandle, drive_id: String) {
    if let Some(hud) = app.get_webview_window("hud") {
        let _ = hud.hide();
    }
    show_main_window(&app);
    let _ = app.emit(EVENT_HUD_SELECT_DRIVE, drive_id);
}

pub fn setup_tray_and_shortcuts(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    // 1. Register Global Shortcut: Alt+Shift+V -> Toggle floating Mini HUD
    let hud_shortcut = Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::KeyV);
    let app_handle_for_shortcut = app.handle().clone();
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |_app, shortcut, event| {
                if event.state == ShortcutState::Pressed && shortcut == &hud_shortcut {
                    toggle_hud_window(&app_handle_for_shortcut);
                }
            })
            .build(),
    )?;

    // Attempt registration (ignore gracefully if another app already claimed Alt+Shift+V)
    if let Err(err) = app.global_shortcut().register(hud_shortcut) {
        eprintln!("[VoidStat] Failed to register global shortcut Alt+Shift+V: {err}");
    }

    // 2. Build System Tray Menu & Minimal Geometric Wireframe Icon
    let show_item = MenuItem::with_id(app, "show_main", "显示 VoidStat 主窗口", true, None::<&str>)?;
    let hud_item = MenuItem::with_id(
        app,
        "toggle_hud",
        "切换 Mini HUD (Alt+Shift+V)",
        true,
        None::<&str>,
    )?;
    let trim_item = MenuItem::with_id(app, "trim_memory", "⚡ 一键释放内存", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 VoidStat", true, None::<&str>)?;

    let tray_menu = MenuBuilder::new(app)
        .item(&show_item)
        .item(&hud_item)
        .separator()
        .item(&trim_item)
        .separator()
        .item(&quit_item)
        .build()?;

    let icon = build_wireframe_tray_icon();

    let _tray = TrayIconBuilder::with_id("voidstat-tray")
        .icon(icon)
        .tooltip("VoidStat — 磁盘透镜与内存指挥台")
        .menu(&tray_menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .on_menu_event(|app_handle, event| match event.id().as_ref() {
            "show_main" => {
                show_main_window(app_handle);
            }
            "toggle_hud" => {
                toggle_hud_window(app_handle);
            }
            "trim_memory" => {
                let handle = app_handle.clone();
                let mem_state = Arc::clone(app_handle.state::<Arc<MemoryMonitorState>>().inner());
                tauri::async_runtime::spawn_blocking(move || {
                    if let Ok(res) = trim_memory_blocking(&mem_state) {
                        let _ = handle.emit(
                            EVENT_TRAY_TRIM_RESULT,
                            TrayTrimEventPayload {
                                freed_bytes: res.freed_bytes,
                                freed_gb: res.freed_gb,
                                trimmed_processes: res.trimmed_processes,
                            },
                        );
                    }
                });
            }
            "quit" => {
                app_handle.exit(0);
            }
            _ => {}
        })
        .build(app)?;

    Ok(())
}
