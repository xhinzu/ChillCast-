mod discord_ipc;
mod stream_server;

use discord_ipc::{
    start_background_discord_worker, DiscordConnectionStatus, DiscordManager, PresencePayload,
    SharedDiscordManager, PRODUCTION_URL,
};
use stream_server::{start_stream_server, StreamServerState};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl};
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Serialize, Deserialize)]
pub struct WebhookResponse {
    pub success: bool,
    #[serde(rename = "messageId")]
    pub message_id: Option<String>,
    pub error: Option<String>,
    #[serde(rename = "notFound")]
    pub not_found: Option<bool>,
}

#[tauri::command]
fn get_discord_status(
    manager: tauri::State<'_, SharedDiscordManager>,
) -> DiscordConnectionStatus {
    manager.lock().unwrap().get_status()
}

#[tauri::command]
fn get_discord_debug_info(
    manager: tauri::State<'_, SharedDiscordManager>,
) -> discord_ipc::DiscordDebugInfo {
    manager.lock().unwrap().get_debug_info()
}

#[tauri::command]
fn set_presence(
    payload: PresencePayload,
    manager: tauri::State<'_, SharedDiscordManager>,
) -> Result<(), String> {
    manager.lock().unwrap().set_payload(Some(payload));
    Ok(())
}

#[tauri::command]
fn clear_presence(manager: tauri::State<'_, SharedDiscordManager>) -> Result<(), String> {
    manager.lock().unwrap().set_payload(None);
    Ok(())
}

#[tauri::command]
fn send_test_presence(
    manager: tauri::State<'_, SharedDiscordManager>,
    app_handle: AppHandle,
) -> Result<(), String> {
    manager.lock().unwrap().send_test_presence()?;

    // Schedule clearing the test presence after 10 seconds
    let manager_clone = manager.inner().clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(10));
        manager_clone.lock().unwrap().sync_presence();
    });

    let _ = app_handle;
    Ok(())
}

#[tauri::command]
fn set_discord_client_id(
    client_id: String,
    manager: tauri::State<'_, SharedDiscordManager>,
) -> Result<(), String> {
    manager.lock().unwrap().set_client_id(client_id);
    Ok(())
}

#[tauri::command]
async fn send_discord_webhook(
    webhook_url: String,
    method: Option<String>,
    message_id: Option<String>,
    payload: Option<serde_json::Value>,
) -> Result<WebhookResponse, String> {
    // Strictly validate webhook URL format
    let valid_prefixes = [
        "https://discord.com/api/webhooks/",
        "https://discordapp.com/api/webhooks/",
        "https://ptb.discord.com/api/webhooks/",
        "https://canary.discord.com/api/webhooks/",
    ];

    if !valid_prefixes.iter().any(|p| webhook_url.starts_with(p)) {
        return Ok(WebhookResponse {
            success: false,
            message_id: None,
            error: Some("Invalid Discord webhook URL format".into()),
            not_found: None,
        });
    }

    let http_client = reqwest::Client::new();
    let method_str = method.unwrap_or_else(|| "POST".into());

    let target_url = if method_str == "PATCH" || method_str == "DELETE" {
        let mid = match message_id {
            Some(m) if !m.trim().is_empty() => m,
            _ => {
                return Ok(WebhookResponse {
                    success: false,
                    message_id: None,
                    error: Some("Missing message ID for PATCH/DELETE".into()),
                    not_found: None,
                });
            }
        };
        format!("{}/messages/{}", webhook_url, mid)
    } else {
        format!("{}?wait=true", webhook_url)
    };

    let req = match method_str.as_str() {
        "PATCH" => http_client.patch(&target_url),
        "DELETE" => http_client.delete(&target_url),
        _ => http_client.post(&target_url),
    };

    let req = if method_str != "DELETE" {
        if let Some(body) = payload {
            req.json(&body)
        } else {
            req
        }
    } else {
        req
    };

    match req.send().await {
        Ok(res) => {
            let status = res.status();
            if status == reqwest::StatusCode::NO_CONTENT || method_str == "DELETE" {
                return Ok(WebhookResponse {
                    success: true,
                    message_id: None,
                    error: None,
                    not_found: None,
                });
            }
            if status == reqwest::StatusCode::NOT_FOUND {
                return Ok(WebhookResponse {
                    success: false,
                    message_id: None,
                    error: Some("Discord message not found".into()),
                    not_found: Some(true),
                });
            }
            if !status.is_success() {
                let err_text = res.text().await.unwrap_or_default();
                return Ok(WebhookResponse {
                    success: false,
                    message_id: None,
                    error: Some(format!("Discord error {}: {}", status, err_text)),
                    not_found: None,
                });
            }

            if let Ok(json_body) = res.json::<serde_json::Value>().await {
                let msg_id = json_body
                    .get("id")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                Ok(WebhookResponse {
                    success: true,
                    message_id: msg_id,
                    error: None,
                    not_found: None,
                })
            } else {
                Ok(WebhookResponse {
                    success: true,
                    message_id: None,
                    error: None,
                    not_found: None,
                })
            }
        }
        Err(err) => Ok(WebhookResponse {
            success: false,
            message_id: None,
            error: Some(err.to_string()),
            not_found: None,
        }),
    }
}

#[tauri::command]
fn hide_window(app_handle: AppHandle) -> Result<(), String> {
    if let Some(w) = app_handle.get_webview_window("main") {
        let _ = w.hide();
    }
    Ok(())
}

#[cfg(windows)]
static SAVED_WIN_STYLE: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);
#[cfg(windows)]
static SAVED_WIN_EXSTYLE: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

#[cfg(windows)]
unsafe extern "system" fn miniplayer_subclass_proc(
    hwnd: *mut std::ffi::c_void,
    msg: u32,
    w_param: usize,
    l_param: isize,
    _uid_subclass: usize,
    _dw_ref_data: usize,
) -> isize {
    #[link(name = "comctl32")]
    extern "system" {
        fn DefSubclassProc(
            hwnd: *mut std::ffi::c_void,
            msg: u32,
            w_param: usize,
            l_param: isize,
        ) -> isize;
    }
    const WM_NCPAINT: u32 = 0x0085;
    const WM_NCACTIVATE: u32 = 0x0086;

    if msg == WM_NCPAINT {
        return 0;
    }
    if msg == WM_NCACTIVATE {
        return 1;
    }
    DefSubclassProc(hwnd, msg, w_param, l_param)
}

#[cfg(windows)]
fn apply_win_miniplayer_dwm(w: &tauri::WebviewWindow, enable: bool) {
    use std::sync::atomic::Ordering;

    #[repr(C)]
    struct Margins {
        left: i32,
        right: i32,
        top: i32,
        bottom: i32,
    }
    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmExtendFrameIntoClientArea(hwnd: *mut std::ffi::c_void, margins: *const Margins) -> i32;
        fn DwmSetWindowAttribute(
            hwnd: *mut std::ffi::c_void,
            attr: u32,
            pv_attr: *const std::ffi::c_void,
            cb_attr: u32,
        ) -> i32;
    }
    #[link(name = "comctl32")]
    extern "system" {
        fn SetWindowSubclass(
            hwnd: *mut std::ffi::c_void,
            pfn_subclass: Option<
                unsafe extern "system" fn(
                    *mut std::ffi::c_void,
                    u32,
                    usize,
                    isize,
                    usize,
                    usize,
                ) -> isize,
            >,
            uid_subclass: usize,
            dw_ref_data: usize,
        ) -> i32;
        fn RemoveWindowSubclass(
            hwnd: *mut std::ffi::c_void,
            pfn_subclass: Option<
                unsafe extern "system" fn(
                    *mut std::ffi::c_void,
                    u32,
                    usize,
                    isize,
                    usize,
                    usize,
                ) -> isize,
            >,
            uid_subclass: usize,
        ) -> i32;
    }
    #[link(name = "user32")]
    extern "system" {
        fn GetWindowLongPtrW(hwnd: *mut std::ffi::c_void, n_index: i32) -> isize;
        fn SetWindowLongPtrW(hwnd: *mut std::ffi::c_void, n_index: i32, dw_new_long: isize) -> isize;
        fn SetWindowPos(
            hwnd: *mut std::ffi::c_void,
            hwnd_insert_after: *mut std::ffi::c_void,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
    }

    const GWL_STYLE: i32 = -16;
    const GWL_EXSTYLE: i32 = -20;
    const WS_BORDER: isize = 0x00800000;
    const WS_DLGFRAME: isize = 0x00400000;
    const WS_CAPTION: isize = 0x00C00000;
    const WS_SYSMENU: isize = 0x00080000;
    const WS_THICKFRAME: isize = 0x00040000;
    const WS_MINIMIZEBOX: isize = 0x00020000;
    const WS_MAXIMIZEBOX: isize = 0x00010000;
    const WS_POPUP: isize = 0x80000000u32 as isize;
    const WS_EX_DLGMODALFRAME: isize = 0x00000001;
    const WS_EX_TOOLWINDOW: isize = 0x00000080;
    const WS_EX_WINDOWEDGE: isize = 0x00000100;
    const WS_EX_CLIENTEDGE: isize = 0x00000200;
    const WS_EX_STATICEDGE: isize = 0x00020000;
    const SWP_FRAMECHANGED: u32 = 0x0020;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOZORDER: u32 = 0x0004;

    if let Ok(hwnd) = w.hwnd() {
        let raw = hwnd.0 as *mut std::ffi::c_void;
        unsafe {
            if enable {
                let current_style = GetWindowLongPtrW(raw, GWL_STYLE);
                let current_ex = GetWindowLongPtrW(raw, GWL_EXSTYLE);
                if SAVED_WIN_STYLE.load(Ordering::Relaxed) == 0 && current_style != 0 {
                    SAVED_WIN_STYLE.store(current_style, Ordering::Relaxed);
                }
                if SAVED_WIN_EXSTYLE.load(Ordering::Relaxed) == 0 && current_ex != 0 {
                    SAVED_WIN_EXSTYLE.store(current_ex, Ordering::Relaxed);
                }
                let stripped = (current_style
                    & !(WS_CAPTION | WS_DLGFRAME | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU | WS_BORDER))
                    | WS_POPUP;
                let stripped_ex = (current_ex
                    & !(WS_EX_DLGMODALFRAME | WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_STATICEDGE))
                    | WS_EX_TOOLWINDOW;
                SetWindowLongPtrW(raw, GWL_STYLE, stripped);
                SetWindowLongPtrW(raw, GWL_EXSTYLE, stripped_ex);
                SetWindowSubclass(raw, Some(miniplayer_subclass_proc), 9001, 0);
            } else {
                RemoveWindowSubclass(raw, Some(miniplayer_subclass_proc), 9001);
                let saved = SAVED_WIN_STYLE.load(Ordering::Relaxed);
                if saved != 0 {
                    SetWindowLongPtrW(raw, GWL_STYLE, saved);
                }
                let saved_ex = SAVED_WIN_EXSTYLE.load(Ordering::Relaxed);
                if saved_ex != 0 {
                    SetWindowLongPtrW(raw, GWL_EXSTYLE, saved_ex);
                }
            }

            // Keep DWM enabled (0 = DWMNCRP_USEWINDOWSTYLE) so Windows never falls back to classic GDI WM_NCACTIVATE
            let nc_policy: u32 = 0;
            let _ = DwmSetWindowAttribute(
                raw,
                2,
                &nc_policy as *const u32 as *const std::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );

            let margins = if enable {
                Margins { left: -1, right: -1, top: -1, bottom: -1 }
            } else {
                Margins { left: 0, right: 0, top: 0, bottom: 0 }
            };
            let _ = DwmExtendFrameIntoClientArea(raw, &margins);

            // DWMWA_WINDOW_CORNER_PREFERENCE = 33; 1 = DWMWCP_DONOTROUND, 0 = DWMWCP_DEFAULT
            let corner_pref: u32 = if enable { 1 } else { 0 };
            let _ = DwmSetWindowAttribute(
                raw,
                33,
                &corner_pref as *const u32 as *const std::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );

            // DWMWA_BORDER_COLOR = 34; 0xFFFFFFFE = DWMWA_COLOR_NONE, 0xFFFFFFFF = DWMWA_COLOR_DEFAULT
            let border_color: u32 = if enable { 0xFFFFFFFE } else { 0xFFFFFFFF };
            let _ = DwmSetWindowAttribute(
                raw,
                34,
                &border_color as *const u32 as *const std::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );

            SetWindowPos(
                raw,
                std::ptr::null_mut(),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED,
            );
        }
    }
}

#[tauri::command]
fn sync_miniplayer_state(app_handle: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    let _ = app_handle.emit_to("miniplayer", "miniplayer-state", payload);
    Ok(())
}

#[tauri::command]
fn send_miniplayer_cmd(app_handle: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    let _ = app_handle.emit_to("main", "miniplayer-cmd", payload);
    Ok(())
}

#[tauri::command]
fn toggle_miniplayer(app_handle: AppHandle, enable: bool, style: Option<String>) -> Result<(), String> {
    if let Some(w) = app_handle.get_webview_window("main") {
        if enable {
            let mode = style.unwrap_or_else(|| "normal".to_string());
            let (win_w, win_h) = match mode.as_str() {
                "dynamic_island" => (410.0, 155.0),
                "scroll_wheel" => (360.0, 136.0),
                "subtle_lyrics" => (450.0, 125.0),
                _ => (380.0, 220.0),
            };
            let _ = w.show();
            let _ = w.unminimize();
            let _ = w.unmaximize();
            let _ = w.set_title("");
            let _ = w.set_resizable(mode == "normal");
            let _ = w.set_decorations(false);
            let _ = w.set_shadow(false);
            let _ = w.set_always_on_top(true);
            let _ = w.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
            #[cfg(windows)]
            apply_win_miniplayer_dwm(&w, true);
            let _ = w.set_decorations(false);
            let _ = w.set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize::new(120.0, 90.0))));
            let _ = w.set_size(tauri::Size::Logical(tauri::LogicalSize::new(win_w, win_h)));

            if let Ok(Some(mon)) = w.current_monitor() {
                let scale = mon.scale_factor();
                let mon_w = mon.size().width as f64 / scale;
                let mon_h = mon.size().height as f64 / scale;
                let (pos_x, pos_y) = match mode.as_str() {
                    "dynamic_island" => ((mon_w - win_w) / 2.0, 10.0),
                    "scroll_wheel" => (16.0, (mon_h - win_h - 48.0).max(16.0)),
                    "subtle_lyrics" => ((mon_w - win_w) / 2.0, (mon_h - win_h - 48.0).max(16.0)),
                    _ => ((mon_w - win_w - 24.0).max(16.0), (mon_h - win_h - 72.0).max(16.0)),
                };
                let _ = w.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(pos_x, pos_y)));
            }

            let _ = w.set_focus();
        } else {
            let _ = w.set_title("MyuJiku");
            let _ = w.set_always_on_top(false);
            #[cfg(windows)]
            apply_win_miniplayer_dwm(&w, false);
            let _ = w.set_background_color(Some(tauri::window::Color(10, 10, 12, 255)));
            let _ = w.set_decorations(true);
            let _ = w.set_shadow(true);
            let _ = w.set_resizable(true);
            let _ = w.set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize::new(320.0, 180.0))));
            let _ = w.set_size(tauri::Size::Logical(tauri::LogicalSize::new(1280.0, 800.0)));
            let _ = w.center();
            let _ = w.show();
            let _ = w.set_focus();
        }
    }
    Ok(())
}

#[tauri::command]
fn quit_app(
    app_handle: AppHandle,
    manager: tauri::State<'_, SharedDiscordManager>,
) -> Result<(), String> {
    manager.lock().unwrap().set_payload(None);
    app_handle.exit(0);
    Ok(())
}

#[tauri::command]
fn update_tray_tooltip(app_handle: AppHandle, title: String, artist: String) -> Result<(), String> {
    if let Some(tray) = app_handle.tray_by_id("main-tray") {
        let tooltip = format!("MyuJiku • {} - {}", title, artist);
        let _ = tray.set_tooltip(Some(tooltip));
    }
    Ok(())
}

#[tauri::command]
fn get_stream_port(server_state: tauri::State<'_, Arc<StreamServerState>>) -> u16 {
    server_state.port
}

#[tauri::command]
fn get_youtube_stream_url(
    video_id: String,
    server_state: tauri::State<'_, Arc<StreamServerState>>,
) -> String {
    format!(
        "http://127.0.0.1:{}/stream?v={}",
        server_state.port, video_id
    )
}

#[tauri::command]
async fn synthesize_rj_speech(
    text: String,
    rate: i32,
    voice_hint: String,
) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let clamped_rate = rate.clamp(-6, 6);
        let safe_text = text.replace('"', "'").replace('`', "");
        let safe_hint = voice_hint.replace('"', "'").replace('`', "");
        let script = format!(
            "Add-Type -AssemblyName System.Speech; \
            $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; \
            $s.Rate = {}; \
            $hint = '{}'; \
            if ($hint -ne '') {{ \
              $v = $s.GetInstalledVoices() | Where-Object {{ $_.VoiceInfo.Name -like \"*$hint*\" -or $_.VoiceInfo.Gender.ToString() -like \"*$hint*\" }} | Select-Object -First 1; \
              if ($v) {{ $s.SelectVoice($v.VoiceInfo.Name) }} \
            }}; \
            $ms = New-Object System.IO.MemoryStream; \
            $s.SetOutputToWaveStream($ms); \
            $s.Speak(\"{}\"); \
            [Convert]::ToBase64String($ms.ToArray())",
            clamped_rate, safe_hint, safe_text
        );

        let output = tokio::task::spawn_blocking(move || {
            std::process::Command::new("powershell")
                .args(["-NoProfile", "-NonInteractive", "-Command", &script])
                .creation_flags(0x08000000)
                .output()
        })
        .await
        .map_err(|e| format!("TTS task failed: {}", e))?
        .map_err(|e| format!("TTS spawn failed: {}", e))?;

        if !output.status.success() {
            return Err("SpeechSynthesizer failed".into());
        }
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (text, rate, voice_hint);
        Err("Native TTS only supported on Windows".into())
    }
}

#[tauri::command]
async fn radio_browser_request(path: String, method: Option<String>) -> Result<String, String> {
    use std::net::ToSocketAddrs;
    use std::time::Duration;

    let clean_path = if path.starts_with('/') {
        path
    } else {
        format!("/{}", path)
    };

    let mut mirrors: Vec<String> = vec![
        "https://de1.api.radio-browser.info".to_string(),
        "https://nl1.api.radio-browser.info".to_string(),
        "https://at1.api.radio-browser.info".to_string(),
    ];

    let seed = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos() as usize)
        .unwrap_or(0);
    if ("all.api.radio-browser.info", 443)
        .to_socket_addrs()
        .is_ok()
        && !mirrors.is_empty()
    {
        let idx = seed % mirrors.len();
        mirrors.swap(0, idx);
    }

    let client = reqwest::Client::builder()
        .user_agent("MyuJiku/1.0.0")
        .timeout(Duration::from_secs(6))
        .build()
        .map_err(|e| format!("HTTP client error: {}", e))?;

    let is_post = method
        .as_deref()
        .map(|m| m.eq_ignore_ascii_case("POST"))
        .unwrap_or(false);

    let mut last_err = String::from("All mirrors failed");
    for (i, base) in mirrors.iter().enumerate() {
        let url = format!("{}{}", base, clean_path);
        let req = if is_post {
            client.post(&url)
        } else {
            client.get(&url)
        };
        match req.send().await {
            Ok(res) if res.status().is_success() => {
                return res
                    .text()
                    .await
                    .map_err(|e| format!("Body read error: {}", e));
            }
            Ok(res) => {
                last_err = format!("HTTP {} from {}", res.status(), base);
            }
            Err(e) => {
                last_err = format!("Request failed for {}: {}", base, e);
            }
        }
        if i + 1 < mirrors.len() {
            tokio::time::sleep(Duration::from_millis(150 * (1 << i))).await;
        }
    }
    Err(last_err)
}

#[tauri::command]
fn get_radio_proxy_token(state: tauri::State<'_, Arc<StreamServerState>>) -> String {
    state.radio_token.clone()
}

#[tauri::command]
fn allow_radio_stream_url(url: String, state: tauri::State<'_, Arc<StreamServerState>>) {
    state.allow_radio_url(&url);
}

pub fn run() {
    let discord_manager: SharedDiscordManager = Arc::new(Mutex::new(DiscordManager::new()));
    let worker_manager = discord_manager.clone();

    let (stream_port, stream_state) = match start_stream_server() {
        Ok(res) => res,
        Err(e) => {
            log::error!("Failed to start local stream server: {}", e);
            (34567, Arc::new(StreamServerState::new(34567)))
        }
    };

    tauri::Builder::default()
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.emit("window-close-requested", ());
            }
        })
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
                let _ = window.unminimize();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .manage(discord_manager)
        .manage(stream_state.clone())
        .invoke_handler(tauri::generate_handler![
            get_discord_status,
            get_discord_debug_info,
            set_presence,
            clear_presence,
            send_test_presence,
            set_discord_client_id,
            send_discord_webhook,
            hide_window,
            quit_app,
            update_tray_tooltip,
            get_stream_port,
            get_youtube_stream_url,
            toggle_miniplayer,
            sync_miniplayer_state,
            send_miniplayer_cmd,
            synthesize_rj_speech,
            radio_browser_request,
            get_radio_proxy_token,
            allow_radio_stream_url
        ])
        .setup(move |app| {
            let app_handle = app.handle().clone();
            let opener_handle = app.handle().clone();

            // Start background worker to auto-detect and auto-connect Discord IPC
            start_background_discord_worker(app_handle, worker_manager);

            // Load remote site in release, or localhost in debug
            let target_url = if cfg!(debug_assertions) {
                "http://localhost:3000"
            } else {
                PRODUCTION_URL
            };

            let webview_url = match target_url.parse::<tauri::Url>() {
                Ok(url) => WebviewUrl::External(url),
                Err(_) => WebviewUrl::App("../src-tauri/fallback/index.html".into()),
            };

            const BRIDGE_SCRIPT: &str = r#"
(function() {
  // Ensure presence is enabled in desktop localStorage
  try {
    if (localStorage.getItem('myujiku_discord_presence_enabled') !== 'false') {
      localStorage.setItem('myujiku_discord_presence_enabled', 'true');
    }
  } catch (e) {}

  var lastSentJson = '';

  function invokeSetPresence(payload) {
    try {
      var jsonStr = JSON.stringify(payload);
      if (jsonStr === lastSentJson) return;
      lastSentJson = jsonStr;
      console.log('[Desktop Bridge] Invoking set_presence:', payload);
      if (window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke) {
        window.__TAURI_INTERNALS__.invoke('set_presence', { payload: payload });
      } else if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) {
        window.__TAURI__.core.invoke('set_presence', { payload: payload });
      }
    } catch (err) {
      console.error('[Desktop Bridge] invoke error:', err);
    }
  }

  function syncFromDom() {
    try {
      var el = document.getElementById('myujiku-discord-presence');
      var title = el ? el.getAttribute('data-title') : null;
      var artist = el ? el.getAttribute('data-artist') : null;
      var coverUrl = el ? el.getAttribute('data-cover-url') : null;
      var duration = el ? parseFloat(el.getAttribute('data-duration') || '0') : 0;
      var position = el ? parseFloat(el.getAttribute('data-position') || '0') : 0;
      var status = el ? (el.getAttribute('data-status') || 'paused') : 'paused';
      var roomCode = el ? (el.getAttribute('data-room-code') || '') : '';

      // Fallback: If #myujiku-discord-presence attributes are not yet set, parse from DOM player bar
      if (!title || !title.trim()) {
        var titleElem = document.querySelector('div.flex.flex-col.justify-center.min-w-0.flex-1 p:first-child');
        if (titleElem && titleElem.textContent && titleElem.textContent.trim() !== 'ChillCast • Ready' && titleElem.textContent.trim() !== 'No Track Selected') {
          title = titleElem.textContent.trim();
        }
        var artistElem = document.querySelector('div.flex.flex-col.justify-center.min-w-0.flex-1 p:nth-child(2)');
        if (artistElem && artistElem.textContent && artistElem.textContent.trim() !== 'Ready' && artistElem.textContent.trim() !== 'Select a playlist or track') {
          artist = artistElem.textContent.trim();
        }
        var imgElem = document.querySelector('div.relative.w-14.h-14 img');
        if (imgElem && imgElem.src) {
          coverUrl = imgElem.src;
        }
      }

      if (!title || !title.trim() || title === 'ChillCast • Ready' || title === 'No Track Selected') {
        return;
      }

      var isPaused = status !== 'playing';
      var nowSec = Math.floor(Date.now() / 1000);
      var startTs = !isPaused ? (nowSec - Math.floor(position)) : null;
      var endTs = (!isPaused && duration > 0 && startTs) ? (startTs + Math.floor(duration)) : null;

      if (!coverUrl || !coverUrl.trim()) {
        var imgElem = document.querySelector('div.relative.w-14.h-14 img') || document.querySelector('img[alt="' + (title || '').replace(/"/g, '\\"') + '"]');
        if (imgElem && imgElem.src) {
          coverUrl = imgElem.src;
        }
      }

      var ytMatch = coverUrl ? coverUrl.match(/(?:v=|youtu\.be\/|\/vi\/|[?&]id=)([A-Za-z0-9_-]{11})/) : null;
      var finalCover = ytMatch
        ? ('https://myujiku.vercel.app/api/cover?id=' + ytMatch[1])
        : (coverUrl && coverUrl.startsWith('https://') ? coverUrl : null);
      var roomUrl = roomCode ? ('https://myujiku.vercel.app/together/' + roomCode) : null;

      var payload = {
        title: title,
        artist: artist || 'Unknown Artist',
        album: null,
        coverUrl: finalCover,
        startTimestamp: startTs,
        endTimestamp: endTs,
        paused: isPaused,
        roomUrl: roomUrl,
        hideDetails: localStorage.getItem('myujiku_discord_presence_hide_details') === 'true'
      };

      invokeSetPresence(payload);
    } catch (e) {
      console.debug('[Desktop Bridge] sync error:', e);
    }
  }

  function initObserver() {
    var target = document.getElementById('myujiku-discord-presence');
    if (target) {
      var observer = new MutationObserver(syncFromDom);
      observer.observe(target, { attributes: true, childList: true });
    }
    syncFromDom();
    setInterval(syncFromDom, 3000);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    initObserver();
  } else {
    document.addEventListener('DOMContentLoaded', initObserver);
  }
})();
"#;

            // Build System Tray Menu
            let show_item = MenuItem::with_id(app, "show", "Show MyuJiku", true, None::<&str>)?;
            let miniplayer_item = MenuItem::with_id(app, "miniplayer", "Show Miniplayer", true, None::<&str>)?;
            let play_pause_item = MenuItem::with_id(app, "play_pause", "Play / Pause", true, None::<&str>)?;
            let next_item = MenuItem::with_id(app, "next", "Next Track", true, None::<&str>)?;
            let prev_item = MenuItem::with_id(app, "prev", "Previous Track", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

            let tray_menu = Menu::with_items(
                app,
                &[
                    &show_item,
                    &miniplayer_item,
                    &play_pause_item,
                    &next_item,
                    &prev_item,
                    &quit_item,
                ],
            )?;

            let _tray = TrayIconBuilder::with_id("main-tray")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("MyuJiku")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                })
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                        }
                        let _ = app.emit("tray-show-app", ());
                    }
                    "miniplayer" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                        }
                        let _ = app.emit("tray-show-miniplayer", ());
                    }
                    "play_pause" => {
                        let _ = app.emit("tray-play-pause", ());
                    }
                    "next" => {
                        let _ = app.emit("tray-next-track", ());
                    }
                    "prev" => {
                        let _ = app.emit("tray-prev-track", ());
                    }
                    "quit" => {
                        let manager = app.state::<SharedDiscordManager>();
                        manager.lock().unwrap().set_payload(None);
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            let full_bridge_script = format!(
                "window.__MYUJIKU_STREAM_PORT__ = {};\nwindow.__MYUJIKU_RADIO_TOKEN__ = {:?};\n{}",
                stream_port, stream_state.radio_token, BRIDGE_SCRIPT
            );

            let _main_window = tauri::WebviewWindowBuilder::new(app, "main", webview_url)
                .title("MyuJiku")
                .inner_size(1280.0, 800.0)
                .min_inner_size(320.0, 180.0)
                .resizable(true)
                .transparent(true)
                .background_color(tauri::window::Color(0, 0, 0, 0))
                .drag_and_drop(false)
                .devtools(true)
                .additional_browser_args(
                    "--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding",
                )
                .initialization_script(&full_bridge_script)
                .on_navigation(move |url| {
                    let host = url.host_str().unwrap_or("");
                    let is_download = url.path().starts_with("/downloads/");
                    let is_allowed = !is_download
                        && (host == "myujiku.vercel.app"
                            || host == "localhost"
                            || host == "127.0.0.1"
                            || host == "discord.com"
                            || host.ends_with(".discord.com")
                            || host == "drtokajdrpcuklkrjdye.supabase.co"
                            || host.ends_with(".supabase.co"));

                    if is_allowed {
                        true
                    } else {
                        // Open external link in default desktop browser
                        let _ = opener_handle.opener().open_url(url.as_str(), None::<&str>);
                        false
                    }
                })
                .build()?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building MyuJiku desktop application");
}
