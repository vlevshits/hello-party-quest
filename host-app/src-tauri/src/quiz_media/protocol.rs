use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use tauri::http::{header, Method, Request, Response, StatusCode, Uri};
use tauri::{Runtime, UriSchemeContext, UriSchemeResponder};

use super::{
    parse_media_filename, quiz_media_root, resolve_program_dir, validate_safe_id,
    MAX_MEDIA_ENTRY_BYTES, PROTOCOL_CHUNK_BYTES,
};

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct ParsedMediaUri {
    pub program_id: String,
    pub file_name: String,
    pub mime_type: &'static str,
}

pub(crate) fn parse_qhmedia_uri(uri: &Uri) -> Result<ParsedMediaUri, StatusCode> {
    if let Some(host) = uri.host() {
        if !host.eq_ignore_ascii_case("localhost")
            && !host.eq_ignore_ascii_case("qhmedia.localhost")
        {
            return Err(StatusCode::BAD_REQUEST);
        }
    }

    let raw_path = uri.path();
    if raw_path.contains('%') || raw_path.contains('\\') || raw_path.contains('\0') {
        return Err(StatusCode::BAD_REQUEST);
    }

    let trimmed = raw_path.strip_prefix('/').unwrap_or(raw_path);
    let mut segments = trimmed.split('/');
    let Some(program_id) = segments.next() else {
        return Err(StatusCode::BAD_REQUEST);
    };
    let Some(file_name) = segments.next() else {
        return Err(StatusCode::BAD_REQUEST);
    };
    if segments.next().is_some() {
        return Err(StatusCode::BAD_REQUEST);
    }

    validate_safe_id(program_id, "program_id").map_err(|_| StatusCode::BAD_REQUEST)?;
    let (_asset_id, _ext, _kind, mime_type) =
        parse_media_filename(file_name).map_err(|_| StatusCode::BAD_REQUEST)?;

    Ok(ParsedMediaUri {
        program_id: program_id.to_string(),
        file_name: file_name.to_string(),
        mime_type,
    })
}

/// Parses a single HTTP `Range: bytes=...` header, clamping each response to `max_chunk` bytes.
pub(crate) fn parse_http_range(
    header_value: &str,
    total_len: u64,
    max_chunk: usize,
) -> Result<(u64, u64), ()> {
    if total_len == 0 || max_chunk == 0 {
        return Err(());
    }
    let trimmed = header_value.trim();
    let Some(prefix) = trimmed.get(..6) else {
        return Err(());
    };
    if !prefix.eq_ignore_ascii_case("bytes=") {
        return Err(());
    }
    let spec = trimmed[6..].trim();
    if spec.is_empty() || spec.contains(',') {
        return Err(());
    }
    let Some((start_str, end_str)) = spec.split_once('-') else {
        return Err(());
    };
    let start_str = start_str.trim();
    let end_str = end_str.trim();

    let (start, requested_end) = if start_str.is_empty() {
        // Suffix range: bytes=-<suffix_len>
        let suffix_len: u64 = end_str.parse().map_err(|_| ())?;
        if suffix_len == 0 {
            return Err(());
        }
        let start = total_len.saturating_sub(suffix_len);
        (start, total_len - 1)
    } else {
        let start: u64 = start_str.parse().map_err(|_| ())?;
        if start >= total_len {
            return Err(());
        }
        let end = if end_str.is_empty() {
            total_len - 1
        } else {
            let parsed_end: u64 = end_str.parse().map_err(|_| ())?;
            if parsed_end < start {
                return Err(());
            }
            parsed_end.min(total_len - 1)
        };
        (start, end)
    };

    let chunk_cap_end = start.saturating_add((max_chunk as u64).saturating_sub(1));
    let clamped_end = requested_end.min(chunk_cap_end).min(total_len - 1);
    Ok((start, clamped_end))
}

fn build_error_response(status: StatusCode, body: &'static [u8]) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(body.to_vec())
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

fn resolve_media_path(
    root: &Path,
    program_id: &str,
    file_name: &str,
) -> Result<std::path::PathBuf, StatusCode> {
    let program_dir =
        resolve_program_dir(root, program_id, false).map_err(|_| StatusCode::BAD_REQUEST)?;
    if !program_dir.exists() {
        return Err(StatusCode::NOT_FOUND);
    }
    let candidate = program_dir.join(file_name);
    if !candidate.exists() {
        return Err(StatusCode::NOT_FOUND);
    }
    let canon_file = fs::canonicalize(&candidate).map_err(|_| StatusCode::NOT_FOUND)?;
    if !canon_file.starts_with(&program_dir) || !canon_file.is_file() {
        return Err(StatusCode::FORBIDDEN);
    }
    Ok(canon_file)
}

pub fn handle_qhmedia_protocol<R: Runtime>(
    ctx: UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    if request.method() == Method::OPTIONS {
        let resp = Response::builder()
            .status(StatusCode::NO_CONTENT)
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .header(header::ACCESS_CONTROL_ALLOW_METHODS, "GET, HEAD, OPTIONS")
            .header(header::ACCESS_CONTROL_ALLOW_HEADERS, "Range")
            .body(Vec::new())
            .unwrap_or_else(|_| Response::new(Vec::new()));
        responder.respond(resp);
        return;
    }

    if request.method() != Method::GET && request.method() != Method::HEAD {
        responder.respond(build_error_response(
            StatusCode::METHOD_NOT_ALLOWED,
            b"Method not allowed",
        ));
        return;
    }

    let parsed = match parse_qhmedia_uri(request.uri()) {
        Ok(p) => p,
        Err(status) => {
            responder.respond(build_error_response(status, b"Invalid media URI"));
            return;
        }
    };

    let root = match quiz_media_root(ctx.app_handle()) {
        Ok(r) => r,
        Err(_) => {
            responder.respond(build_error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                b"Storage unavailable",
            ));
            return;
        }
    };

    let is_head = request.method() == Method::HEAD;
    let range_header = request
        .headers()
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    tauri::async_runtime::spawn_blocking(move || {
        let response = serve_media_blocking(&root, &parsed, is_head, range_header.as_deref());
        responder.respond(response);
    });
}

fn serve_media_blocking(
    root: &Path,
    parsed: &ParsedMediaUri,
    is_head: bool,
    range_header: Option<&str>,
) -> Response<Vec<u8>> {
    let file_path = match resolve_media_path(root, &parsed.program_id, &parsed.file_name) {
        Ok(p) => p,
        Err(status) => return build_error_response(status, b"Media not found"),
    };

    let mut file = match File::open(&file_path) {
        Ok(f) => f,
        Err(_) => return build_error_response(StatusCode::NOT_FOUND, b"Unable to open media"),
    };

    let total_len = match file.metadata() {
        Ok(m) => m.len(),
        Err(_) => {
            return build_error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                b"Unable to read media metadata",
            )
        }
    };

    if total_len > MAX_MEDIA_ENTRY_BYTES {
        return build_error_response(StatusCode::PAYLOAD_TOO_LARGE, b"Media exceeds size limit");
    }

    if is_head {
        return Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, parsed.mime_type)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_LENGTH, total_len.to_string())
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .header("X-Content-Type-Options", "nosniff")
            .body(Vec::new())
            .unwrap_or_else(|_| Response::new(Vec::new()));
    }

    if let Some(raw_range) = range_header {
        let (start, end) = match parse_http_range(raw_range, total_len, PROTOCOL_CHUNK_BYTES) {
            Ok(bounds) => bounds,
            Err(()) => {
                return Response::builder()
                    .status(StatusCode::RANGE_NOT_SATISFIABLE)
                    .header(header::CONTENT_RANGE, format!("bytes */{total_len}"))
                    .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                    .body(Vec::new())
                    .unwrap_or_else(|_| Response::new(Vec::new()));
            }
        };

        let len = (end - start + 1) as usize;
        if file.seek(SeekFrom::Start(start)).is_err() {
            return build_error_response(StatusCode::INTERNAL_SERVER_ERROR, b"Seek error");
        }
        let mut buf = vec![0u8; len];
        if file.read_exact(&mut buf).is_err() {
            return build_error_response(StatusCode::INTERNAL_SERVER_ERROR, b"Read error");
        }

        return Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_TYPE, parsed.mime_type)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_LENGTH, len.to_string())
            .header(
                header::CONTENT_RANGE,
                format!("bytes {start}-{end}/{total_len}"),
            )
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .header("X-Content-Type-Options", "nosniff")
            .body(buf)
            .unwrap_or_else(|_| Response::new(Vec::new()));
    }

    let mut full_buf = Vec::with_capacity(total_len as usize);
    if file.read_to_end(&mut full_buf).is_err() {
        return build_error_response(StatusCode::INTERNAL_SERVER_ERROR, b"Read error");
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, parsed.mime_type)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, full_buf.len().to_string())
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header("X-Content-Type-Options", "nosniff")
        .body(full_buf)
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_qhmedia_uri_accepts_valid_paths() {
        let uri: Uri = "qhmedia://localhost/prog-1/asset_abc.mp4".parse().unwrap();
        let parsed = parse_qhmedia_uri(&uri).unwrap();
        assert_eq!(parsed.program_id, "prog-1");
        assert_eq!(parsed.file_name, "asset_abc.mp4");
        assert_eq!(parsed.mime_type, "video/mp4");

        let win_uri: Uri = "http://qhmedia.localhost/Demo1/img-2.PNG".parse().unwrap();
        let parsed_win = parse_qhmedia_uri(&win_uri).unwrap();
        assert_eq!(parsed_win.program_id, "Demo1");
        assert_eq!(parsed_win.mime_type, "image/png");
    }

    #[test]
    fn parse_qhmedia_uri_rejects_traversal_and_invalid_segments() {
        for bad in [
            "qhmedia://localhost/../secret/file.png",
            "qhmedia://localhost/prog/../../etc/passwd",
            "qhmedia://localhost/prog/%2e%2e/a.png",
            "qhmedia://localhost/prog/a.html",
            "qhmedia://localhost/prog/sub/a.png",
            "qhmedia://localhost/prog",
            "qhmedia://evil.example/prog/a.png",
        ] {
            let uri: Uri = bad.parse().unwrap();
            assert!(parse_qhmedia_uri(&uri).is_err(), "expected err for {bad}");
        }
    }

    #[test]
    fn parse_http_range_handles_open_bounded_suffix_and_invalid() {
        assert_eq!(
            parse_http_range("bytes=0-1023", 10_000, 256 * 1024),
            Ok((0, 1023))
        );
        assert_eq!(
            parse_http_range("bytes=0-", 1_000_000, 262_144),
            Ok((0, 262_143))
        );
        assert_eq!(
            parse_http_range("bytes=900000-", 1_000_000, 262_144),
            Ok((900_000, 999_999))
        );
        assert_eq!(
            parse_http_range("bytes=-500", 10_000, 262_144),
            Ok((9_500, 9_999))
        );
        assert!(parse_http_range("bytes=10000-", 10_000, 262_144).is_err());
        assert!(parse_http_range("bytes=500-100", 10_000, 262_144).is_err());
        assert!(parse_http_range("bytes=0-1,2-3", 10_000, 262_144).is_err());
        assert!(parse_http_range("items=0-5", 10_000, 262_144).is_err());
        assert!(parse_http_range("bytes=0-0", 0, 262_144).is_err());
    }

    #[test]
    fn path_and_extension_validators_enforce_allowlist() {
        use super::super::{normalize_and_validate_ext, validate_safe_id};
        assert!(validate_safe_id("prog_1-ABC", "program_id").is_ok());
        for bad in ["", "../etc", "a/b", "a\\b", "a.b", "a\0b"] {
            assert!(validate_safe_id(bad, "program_id").is_err());
        }
        assert_eq!(
            normalize_and_validate_ext(".MP4", Some("video")),
            Ok(("mp4".to_string(), "video", "video/mp4"))
        );
        assert!(normalize_and_validate_ext("mp4", Some("image")).is_err());
        assert!(normalize_and_validate_ext("html", None).is_err());
        assert!(normalize_and_validate_ext("js", None).is_err());
    }
}
