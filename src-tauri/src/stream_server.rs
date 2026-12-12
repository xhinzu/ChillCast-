use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::net::{IpAddr, ToSocketAddrs};
use std::path::PathBuf;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tiny_http::{Header, Response, Server, StatusCode};

pub struct StreamServerState {
    pub port: u16,
    pub radio_token: String,
    url_cache: Mutex<HashMap<String, (String, Instant)>>,
    allowed_radio_urls: Mutex<HashSet<String>>,
    latest_icy_meta: Mutex<Option<(String, Option<String>, String)>>, // (raw, artist, title)
    client: reqwest::blocking::Client,
    no_redirect_client: reqwest::blocking::Client,
}

impl StreamServerState {
    pub fn new(port: u16) -> Self {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(123456789);
        let radio_token = format!("r{:x}{:x}", nanos, std::process::id());
        Self {
            port,
            radio_token,
            url_cache: Mutex::new(HashMap::new()),
            allowed_radio_urls: Mutex::new(HashSet::new()),
            latest_icy_meta: Mutex::new(None),
            client: reqwest::blocking::Client::builder()
                .timeout(Duration::from_secs(30))
                .build()
                .unwrap_or_else(|_| reqwest::blocking::Client::new()),
            no_redirect_client: reqwest::blocking::Client::builder()
                .redirect(reqwest::redirect::Policy::none())
                .timeout(Duration::from_secs(15))
                .user_agent("MyuJiku/1.0.0")
                .build()
                .unwrap_or_else(|_| reqwest::blocking::Client::new()),
        }
    }

    pub fn allow_radio_url(&self, url: &str) {
        if let Ok(mut set) = self.allowed_radio_urls.lock() {
            let trimmed = url.trim().to_string();
            set.insert(trimmed.clone());
            // Also allow base prefix for HLS segments from the same directory
            if let Some(idx) = trimmed.rfind('/') {
                set.insert(trimmed[..=idx].to_string());
            }
            if set.len() > 250 {
                set.clear();
                set.insert(trimmed);
            }
        }
    }

    pub fn is_radio_url_allowed(&self, url: &str) -> bool {
        if let Ok(set) = self.allowed_radio_urls.lock() {
            if set.contains(url) {
                return true;
            }
            for entry in set.iter() {
                if entry.ends_with('/') && url.starts_with(entry.as_str()) {
                    return true;
                }
            }
        }
        false
    }

    pub fn set_icy_meta(&self, raw: String, artist: Option<String>, title: String) {
        if let Ok(mut guard) = self.latest_icy_meta.lock() {
            *guard = Some((raw, artist, title));
        }
    }

    pub fn get_icy_meta(&self) -> Option<(String, Option<String>, String)> {
        self.latest_icy_meta.lock().ok().and_then(|g| g.clone())
    }

    pub fn get_cached_url(&self, video_id: &str) -> Option<String> {
        let mut cache = self.url_cache.lock().ok()?;
        if let Some((url, expires_at)) = cache.get(video_id) {
            if *expires_at > Instant::now() {
                return Some(url.clone());
            } else {
                cache.remove(video_id);
            }
        }
        None
    }

    pub fn set_cached_url(&self, video_id: String, url: String) {
        if let Ok(mut cache) = self.url_cache.lock() {
            cache.insert(
                video_id,
                (url, Instant::now() + Duration::from_secs(2 * 3600)),
            );
        }
    }

    pub fn remove_cached_url(&self, video_id: &str) {
        if let Ok(mut cache) = self.url_cache.lock() {
            cache.remove(video_id);
        }
    }
}

pub fn find_ytdl_binary() -> PathBuf {
    // 1. Check relative to current executable (packaged NSIS / portable app)
    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(parent) = current_exe.parent() {
            let exe_candidates = [
                parent.join("yt-dlp.exe"),
                parent.join("_up_").join("yt-dlp.exe"),
                parent.join("resources").join("yt-dlp.exe"),
                parent.join("resources").join("_up_").join("yt-dlp.exe"),
                parent.join("..").join("yt-dlp.exe"),
            ];
            for candidate in exe_candidates {
                if candidate.exists() {
                    log::info!("[StreamServer] Using bundled yt-dlp at {:?}", candidate);
                    return candidate;
                }
            }
        }
    }

    // 2. Check development workspace and common local install paths
    let dev_candidates = [
        PathBuf::from("yt-dlp.exe"),
        PathBuf::from("_up_\\yt-dlp.exe"),
        PathBuf::from("../yt-dlp.exe"),
        PathBuf::from("F:\\Vibecode\\chillcast\\yt-dlp.exe"),
    ];
    for cand in dev_candidates {
        if cand.exists() {
            log::info!("[StreamServer] Using dev yt-dlp at {:?}", cand);
            return cand;
        }
    }

    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let local_candidates = [
            PathBuf::from(&local_app_data).join("MyuJiku").join("_up_").join("yt-dlp.exe"),
            PathBuf::from(&local_app_data).join("MyuJiku").join("yt-dlp.exe"),
        ];
        for cand in local_candidates {
            if cand.exists() {
                log::info!("[StreamServer] Using AppData yt-dlp at {:?}", cand);
                return cand;
            }
        }
    }

    log::warn!("[StreamServer] yt-dlp.exe not found in app or _up_ folders; falling back to PATH");
    PathBuf::from("yt-dlp.exe")
}

pub fn resolve_direct_url(state: &StreamServerState, video_id: &str) -> Result<String, String> {
    if let Some(cached) = state.get_cached_url(video_id) {
        return Ok(cached);
    }

    let ytdl_path = find_ytdl_binary();
    let url = format!("https://www.youtube.com/watch?v={}", video_id);

    let mut cmd = Command::new(&ytdl_path);
    cmd.args([
        "-g",
        "-f",
        "bestaudio[ext=m4a][abr>=160]/bestaudio[ext=webm][abr>=160]/bestaudio/best",
        "--audio-quality",
        "0",
        "--extractor-args",
        "youtube:player_client=android,web",
        "--no-playlist",
        "--no-warnings",
        &url,
    ]);

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    let output = cmd
        .output()
        .map_err(|e| format!("Failed to spawn yt-dlp at {:?}: {}", ytdl_path, e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "yt-dlp failed (code {:?}): {}",
            output.status.code(),
            stderr
        ));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let direct_url = stdout
        .lines()
        .find(|l| l.trim().starts_with("http"))
        .ok_or_else(|| "No stream URL found in yt-dlp output".to_string())?
        .trim()
        .to_string();

    state.set_cached_url(video_id.to_string(), direct_url.clone());
    Ok(direct_url)
}

pub fn start_stream_server() -> Result<(u16, Arc<StreamServerState>), String> {
    // Bind to 127.0.0.1 on port 34567, or fallback to port 0 (OS chosen)
    let server = Server::http("127.0.0.1:34567")
        .or_else(|_| Server::http("127.0.0.1:0"))
        .map_err(|e| format!("Failed to bind local stream server: {}", e))?;

    let port = server.server_addr().to_ip().map(|a| a.port()).unwrap_or(34567);
    let state = Arc::new(StreamServerState::new(port));
    let state_clone = Arc::clone(&state);

    std::thread::spawn(move || {
        log::info!(
            "[StreamServer] Local streaming server listening on 127.0.0.1:{}",
            port
        );
        for request in server.incoming_requests() {
            let state = Arc::clone(&state_clone);
            std::thread::spawn(move || {
                handle_client_request(request, &state);
            });
        }
    });

    Ok((port, state))
}

fn handle_client_request(request: tiny_http::Request, state: &StreamServerState) {
    let method = request.method().as_str().to_uppercase();
    let url = request.url().to_string();

    // CORS preflight
    if method == "OPTIONS" {
        let response = Response::empty(StatusCode(204))
            .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap())
            .with_header(
                Header::from_bytes(
                    &b"Access-Control-Allow-Methods"[..],
                    &b"GET, HEAD, OPTIONS"[..],
                )
                .unwrap(),
            )
            .with_header(
                Header::from_bytes(
                    &b"Access-Control-Allow-Headers"[..],
                    &b"Range, Content-Type, Accept, Authorization"[..],
                )
                .unwrap(),
            )
            .with_header(
                Header::from_bytes(
                    &b"Access-Control-Expose-Headers"[..],
                    &b"Content-Range, Content-Length, Accept-Ranges"[..],
                )
                .unwrap(),
            )
            .with_header(
                Header::from_bytes(
                    &b"Access-Control-Allow-Private-Network"[..],
                    &b"true"[..],
                )
                .unwrap(),
            );
        let _ = request.respond(response);
        return;
    }

    if url.starts_with("/radio/meta") {
        let token = get_query_param(&url, "token").unwrap_or_default();
        if token != state.radio_token {
            let response = Response::from_string("Forbidden")
                .with_status_code(StatusCode(403))
                .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap());
            let _ = request.respond(response);
            return;
        }
        let body = if let Some((raw, artist, title)) = state.get_icy_meta() {
            serde_json::json!({ "raw": raw, "artist": artist, "title": title }).to_string()
        } else {
            "null".to_string()
        };
        let response = Response::from_string(body)
            .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap())
            .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap());
        let _ = request.respond(response);
        return;
    }

    if url.starts_with("/radio/stream") {
        handle_radio_stream_request(request, &url, state);
        return;
    }

    // Extract video ID from /stream?v=...
    let video_id = url.split('?').nth(1).and_then(|query| {
        query.split('&').find_map(|pair| {
            let mut parts = pair.split('=');
            if parts.next()? == "v" {
                Some(parts.next()?.to_string())
            } else {
                None
            }
        })
    });

    let video_id = match video_id {
        Some(v) if v.len() == 11 => v,
        _ => {
            let response = Response::from_string("Missing or invalid v parameter (11 chars required)")
                .with_status_code(StatusCode(400))
                .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap());
            let _ = request.respond(response);
            return;
        }
    };

    let force_retry = get_query_param(&url, "retry").as_deref() == Some("1");
    if force_retry {
        state.remove_cached_url(&video_id);
    }

    let direct_url = match resolve_direct_url(state, &video_id) {
        Ok(u) => u,
        Err(err) => {
            log::error!("[StreamServer] Failed to resolve video {}: {}", video_id, err);
            let response = Response::from_string(format!("Error: {}", err))
                .with_status_code(StatusCode(500))
                .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap());
            let _ = request.respond(response);
            return;
        }
    };

    // Forward Range header if present
    let range_val = request
        .headers()
        .iter()
        .find(|h| h.field.as_str().as_bytes().eq_ignore_ascii_case(b"range"))
        .and_then(|h| std::str::from_utf8(h.value.as_bytes()).ok())
        .map(|s| s.to_string());

    let mut req_builder = state.client.get(&direct_url);
    if let Some(ref r) = range_val {
        req_builder = req_builder.header("Range", r.as_str());
    }

    let mut upstream_attempt = req_builder.send();
    if let Ok(ref res) = upstream_attempt {
        let code = res.status().as_u16();
        if code == 403 || code == 404 || code == 410 || code >= 500 {
            state.remove_cached_url(&video_id);
            if let Ok(fresh_url) = resolve_direct_url(state, &video_id) {
                let mut retry_req = state.client.get(&fresh_url);
                if let Some(ref r) = range_val {
                    retry_req = retry_req.header("Range", r.as_str());
                }
                upstream_attempt = retry_req.send();
            }
        }
    }

    match upstream_attempt {
        Ok(upstream_res) => {
            let status = upstream_res.status().as_u16();
            let content_type = upstream_res
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("audio/mp4")
                .to_string();

            let content_range = upstream_res
                .headers()
                .get(reqwest::header::CONTENT_RANGE)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string());

            let content_length = upstream_res
                .headers()
                .get(reqwest::header::CONTENT_LENGTH)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.parse::<usize>().ok());

            let mut response = Response::new(
                StatusCode(status),
                vec![
                    Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap(),
                    Header::from_bytes(&b"Access-Control-Allow-Private-Network"[..], &b"true"[..]).unwrap(),
                    Header::from_bytes(&b"Access-Control-Expose-Headers"[..], &b"Content-Range, Content-Length, Accept-Ranges"[..]).unwrap(),
                    Header::from_bytes(&b"Accept-Ranges"[..], &b"bytes"[..]).unwrap(),
                    Header::from_bytes(&b"Content-Type"[..], content_type.as_bytes()).unwrap(),
                ],
                upstream_res,
                content_length,
                None,
            );

            if let Some(cr) = content_range {
                if let Ok(h) = Header::from_bytes(&b"Content-Range"[..], cr.as_bytes()) {
                    response.add_header(h);
                }
            }

            let _ = request.respond(response);
        }
        Err(err) => {
            let response = Response::from_string(format!("Upstream error: {}", err))
                .with_status_code(StatusCode(502))
                .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap());
            let _ = request.respond(response);
        }
    }
}

fn get_query_param(url: &str, key: &str) -> Option<String> {
    let query = url.split('?').nth(1)?;
    for pair in query.split('&') {
        let mut parts = pair.splitn(2, '=');
        if parts.next()? == key {
            let val = parts.next().unwrap_or("");
            return Some(percent_decode(val));
        }
    }
    None
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(b) = u8::from_str_radix(hex, 16) {
                    out.push(b);
                    i += 3;
                    continue;
                }
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

pub fn is_forbidden_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let o = v4.octets();
            v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_multicast()
                || v4.is_broadcast()
                || v4.is_unspecified()
                || (o[0] == 100 && (o[1] & 0b1100_0000) == 64) // CGNAT 100.64.0.0/10
                || o[0] == 0
        }
        IpAddr::V6(v6) => {
            let seg = v6.segments();
            v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_multicast()
                || (seg[0] & 0xfe00) == 0xfc00 // Unique local fc00::/7
                || (seg[0] & 0xffc0) == 0xfe80 // Link-local fe80::/10
        }
    }
}

pub fn validate_external_radio_url(raw_url: &str) -> Result<reqwest::Url, String> {
    let parsed = reqwest::Url::parse(raw_url.trim()).map_err(|e| format!("Invalid URL: {}", e))?;
    match parsed.scheme() {
        "http" | "https" => {}
        other => return Err(format!("Unsupported scheme: {}", other)),
    }
    let host = parsed.host_str().ok_or_else(|| "Missing host".to_string())?;
    if host.eq_ignore_ascii_case("localhost") {
        return Err("Loopback host blocked".to_string());
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        if is_forbidden_ip(ip) {
            return Err("Private or loopback IP blocked".to_string());
        }
        return Ok(parsed);
    }
    let port = parsed.port_or_known_default().unwrap_or(80);
    let addrs = (host, port)
        .to_socket_addrs()
        .map_err(|e| format!("DNS resolution failed: {}", e))?;
    let mut count = 0;
    for addr in addrs {
        count += 1;
        if is_forbidden_ip(addr.ip()) {
            return Err("Resolved to forbidden internal IP".to_string());
        }
    }
    if count == 0 {
        return Err("No DNS records found".to_string());
    }
    Ok(parsed)
}

pub fn extract_icy_stream_title(meta_bytes: &[u8]) -> Option<(String, Option<String>, String)> {
    let end = meta_bytes
        .iter()
        .rposition(|&b| b != 0)
        .map(|i| i + 1)
        .unwrap_or(0);
    if end == 0 {
        return None;
    }
    let slice = &meta_bytes[..end];
    let text = match std::str::from_utf8(slice) {
        Ok(s) => s.to_string(),
        Err(_) => slice.iter().map(|&b| b as char).collect(),
    };
    let lower = text.to_lowercase();
    let idx = lower.find("streamtitle=")?;
    let after = text[idx + "streamtitle=".len()..].trim_start();
    let quote = after.chars().next()?;
    if quote != '\'' && quote != '"' {
        return None;
    }
    let rest = &after[quote.len_utf8()..];
    let end_q = rest.find(quote)?;
    let raw = rest[..end_q].trim().to_string();
    if raw.is_empty() {
        return None;
    }
    if let Some(sep) = raw.find(" - ") {
        let artist = raw[..sep].trim().to_string();
        let title = raw[sep + 3..].trim().to_string();
        if !title.is_empty() {
            return Some((raw, Some(artist), title));
        }
    }
    Some((raw.clone(), None, raw))
}

pub struct IcyStrippingReader<R: Read> {
    inner: R,
    metaint: usize,
    audio_remaining: usize,
    reading_len: bool,
    meta_remaining: usize,
    meta_buf: Vec<u8>,
    on_meta: Box<dyn FnMut(String, Option<String>, String) + Send>,
}

impl<R: Read> IcyStrippingReader<R> {
    pub fn new<F>(inner: R, metaint: usize, on_meta: F) -> Self
    where
        F: FnMut(String, Option<String>, String) + Send + 'static,
    {
        Self {
            inner,
            metaint,
            audio_remaining: metaint,
            reading_len: false,
            meta_remaining: 0,
            meta_buf: Vec::new(),
            on_meta: Box::new(on_meta),
        }
    }
}

impl<R: Read> Read for IcyStrippingReader<R> {
    fn read(&mut self, out: &mut [u8]) -> std::io::Result<usize> {
        if self.metaint == 0 {
            return self.inner.read(out);
        }
        let mut raw_buf = vec![0u8; out.len().clamp(256, 8192)];
        loop {
            let n = self.inner.read(&mut raw_buf)?;
            if n == 0 {
                return Ok(0);
            }
            let mut written = 0;
            let mut i = 0;
            while i < n {
                if self.reading_len {
                    let meta_len = (raw_buf[i] as usize) * 16;
                    i += 1;
                    self.reading_len = false;
                    if meta_len == 0 {
                        self.audio_remaining = self.metaint;
                    } else {
                        self.meta_remaining = meta_len;
                        self.meta_buf.clear();
                    }
                    continue;
                }
                if self.meta_remaining > 0 {
                    let take = self.meta_remaining.min(n - i);
                    self.meta_buf.extend_from_slice(&raw_buf[i..i + take]);
                    i += take;
                    self.meta_remaining -= take;
                    if self.meta_remaining == 0 {
                        if let Some((raw, artist, title)) = extract_icy_stream_title(&self.meta_buf) {
                            (self.on_meta)(raw, artist, title);
                        }
                        self.meta_buf.clear();
                        self.audio_remaining = self.metaint;
                    }
                    continue;
                }
                let space = out.len() - written;
                if space == 0 {
                    break;
                }
                let take = self.audio_remaining.min(n - i).min(space);
                out[written..written + take].copy_from_slice(&raw_buf[i..i + take]);
                written += take;
                i += take;
                self.audio_remaining -= take;
                if self.audio_remaining == 0 {
                    self.reading_len = true;
                }
            }
            if written > 0 {
                return Ok(written);
            }
        }
    }
}

fn fetch_with_ssrf_redirects(
    state: &StreamServerState,
    initial_url: &str,
) -> Result<reqwest::blocking::Response, String> {
    let mut current = initial_url.to_string();
    for _ in 0..5 {
        let parsed = validate_external_radio_url(&current)?;
        let res = state
            .no_redirect_client
            .get(parsed)
            .header("Icy-MetaData", "1")
            .send()
            .map_err(|e| format!("Upstream request failed: {}", e))?;

        if res.status().is_redirection() {
            if let Some(loc) = res.headers().get(reqwest::header::LOCATION).and_then(|v| v.to_str().ok()) {
                let next_url = res
                    .url()
                    .join(loc)
                    .map_err(|e| format!("Bad redirect URL: {}", e))?
                    .to_string();
                current = next_url;
                continue;
            }
        }
        return Ok(res);
    }
    Err("Too many redirects".to_string())
}

fn handle_radio_stream_request(
    request: tiny_http::Request,
    req_url: &str,
    state: &StreamServerState,
) {
    let token = get_query_param(req_url, "token").unwrap_or_default();
    if token != state.radio_token {
        let _ = request.respond(
            Response::from_string("Forbidden")
                .with_status_code(StatusCode(403))
                .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap()),
        );
        return;
    }

    let target_url = match get_query_param(req_url, "url") {
        Some(u) if !u.is_empty() => u,
        _ => {
            let _ = request.respond(
                Response::from_string("Missing url")
                    .with_status_code(StatusCode(400))
                    .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap()),
            );
            return;
        }
    };

    if !state.is_radio_url_allowed(&target_url) {
        let _ = request.respond(
            Response::from_string("URL not in allowed session stations")
                .with_status_code(StatusCode(403))
                .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap()),
        );
        return;
    }

    let upstream = match fetch_with_ssrf_redirects(state, &target_url) {
        Ok(r) => r,
        Err(err) => {
            let _ = request.respond(
                Response::from_string(err)
                    .with_status_code(StatusCode(403))
                    .with_header(Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap()),
            );
            return;
        }
    };

    let status = upstream.status().as_u16();
    let content_type = upstream
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("audio/mpeg")
        .to_string();

    let metaint = upstream
        .headers()
        .get("icy-metaint")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<usize>().ok())
        .unwrap_or(0);

    let state_ptr = state as *const StreamServerState as usize;
    let reader = IcyStrippingReader::new(upstream, metaint, move |raw, artist, title| {
        // Safety: StreamServerState is leaked/Arc-lived for the entire app lifetime
        let st = unsafe { &*(state_ptr as *const StreamServerState) };
        st.set_icy_meta(raw, artist, title);
    });

    let response = Response::new(
        StatusCode(status),
        vec![
            Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap(),
            Header::from_bytes(&b"Content-Type"[..], content_type.as_bytes()).unwrap(),
            Header::from_bytes(&b"Cache-Control"[..], &b"no-store"[..]).unwrap(),
        ],
        reader,
        None,
        None,
    );
    let _ = request.respond(response);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn ssrf_blocks_private_and_loopback() {
        assert!(is_forbidden_ip("127.0.0.1".parse().unwrap()));
        assert!(is_forbidden_ip("10.0.0.5".parse().unwrap()));
        assert!(is_forbidden_ip("172.16.4.1".parse().unwrap()));
        assert!(is_forbidden_ip("192.168.1.1".parse().unwrap()));
        assert!(is_forbidden_ip("169.254.169.254".parse().unwrap()));
        assert!(is_forbidden_ip("::1".parse().unwrap()));
        assert!(is_forbidden_ip("fc00::1".parse().unwrap()));
        assert!(is_forbidden_ip("fe80::1".parse().unwrap()));
        assert!(!is_forbidden_ip("8.8.8.8".parse().unwrap()));
        assert!(!is_forbidden_ip("1.1.1.1".parse().unwrap()));
    }

    #[test]
    fn icy_stripper_removes_metadata_and_extracts_title() {
        let metaint = 4usize;
        let meta_str = b"StreamTitle='Daft Punk - One More Time';\0\0\0\0\0\0\0\0\0";
        // 48 bytes = 3 * 16
        let mut payload = vec![0u8; 48];
        let copy_len = meta_str.len().min(48);
        payload[..copy_len].copy_from_slice(&meta_str[..copy_len]);

        let mut stream = Vec::new();
        stream.extend_from_slice(b"ABCD");
        stream.push(3); // 3 * 16 = 48
        stream.extend_from_slice(&payload);
        stream.extend_from_slice(b"EFGH");

        let titles = Arc::new(Mutex::new(Vec::new()));
        let titles_cb = Arc::clone(&titles);
        let mut reader = IcyStrippingReader::new(Cursor::new(stream), metaint, move |raw, artist, title| {
            titles_cb.lock().unwrap().push((raw, artist, title));
        });
        let mut out = Vec::new();
        reader.read_to_end(&mut out).unwrap();

        let captured = titles.lock().unwrap();
        assert_eq!(out, b"ABCDEFGH");
        assert_eq!(captured.len(), 1);
        assert_eq!(captured[0].1.as_deref(), Some("Daft Punk"));
        assert_eq!(captured[0].2, "One More Time");
    }
}
