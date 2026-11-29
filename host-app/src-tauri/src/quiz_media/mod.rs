pub mod bundle;
pub mod protocol;

use std::collections::{HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::ipc::{InvokeBody, Request};
use tauri::Manager;
use uuid::Uuid;

pub use bundle::{export_quiz_bundle, import_quiz_bundle};

pub const MAX_MANIFEST_BYTES: usize = 10 * 1024 * 1024; // 10 MiB
pub const MAX_MEDIA_ENTRY_BYTES: u64 = 250 * 1024 * 1024; // 250 MiB
pub const MAX_BUNDLE_UNCOMPRESSED_BYTES: u64 = 1024 * 1024 * 1024; // 1 GiB
pub const MAX_ARCHIVE_ENTRIES: usize = 500;
pub const MAX_UPLOAD_CHUNK_BYTES: usize = 1024 * 1024; // 1 MiB
pub const PROTOCOL_CHUNK_BYTES: usize = 256 * 1024; // 256 KiB
const UPLOAD_SESSION_TTL: Duration = Duration::from_secs(3600);

#[cfg(target_os = "ios")]
extern "C" {
    fn set_ios_quiz_media_root(path: *const std::ffi::c_char);
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuizMediaFileMeta {
    pub id: String,
    pub kind: String,
    pub url: String,
    pub mime_type: String,
    pub file_name: String,
    pub byte_size: u64,
    pub ext: String,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuizImportedBundle {
    pub program_id: String,
    pub manifest: serde_json::Value,
    pub media: Vec<QuizMediaFileMeta>,
    pub media_urls: HashMap<String, String>,
}

#[derive(Debug)]
struct UploadSession {
    program_id: String,
    asset_id: String,
    ext: String,
    kind: &'static str,
    mime_type: &'static str,
    file_name: String,
    expected_bytes: u64,
    bytes_written: u64,
    part_path: PathBuf,
    final_path: PathBuf,
    in_flight: bool,
    created_at: Instant,
}

#[derive(Default)]
pub struct QuizMediaState {
    uploads: Mutex<HashMap<String, UploadSession>>,
}

/// Initializes the `$APP_DATA/quiz-media` root directory and notifies iOS Swift if applicable.
pub fn init_quiz_media(app: &tauri::AppHandle) -> Result<(), String> {
    let root = ensure_quiz_media_root(app)?;
    #[cfg(target_os = "ios")]
    {
        if let Some(root_str) = root.to_str() {
            if let Ok(c_path) = std::ffi::CString::new(root_str) {
                unsafe {
                    set_ios_quiz_media_root(c_path.as_ptr());
                }
            }
        }
    }
    let _ = root;
    Ok(())
}

pub(crate) fn quiz_media_root<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<PathBuf, String> {
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    Ok(app_data.join("quiz-media"))
}

pub(crate) fn ensure_quiz_media_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let root = quiz_media_root(app)?;
    fs::create_dir_all(&root).map_err(|e| format!("Failed to create quiz-media root: {e}"))?;
    Ok(root)
}

/// Validates a path identifier (`program_id` or `asset_id`) as `[A-Za-z0-9_-]` (1..=128 chars).
pub(crate) fn validate_safe_id(id: &str, label: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 128 {
        return Err(format!("Invalid {label}: length must be 1..=128"));
    }
    if !id
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return Err(format!(
            "Invalid {label}: only ASCII alphanumeric, '_', and '-' are allowed"
        ));
    }
    Ok(())
}

/// Normalizes an extension (stripping optional leading `.`) and validates it against the media allowlist.
/// Returns `(normalized_ext, kind, mime_type)`.
pub(crate) fn normalize_and_validate_ext(
    raw_ext: &str,
    expected_kind: Option<&str>,
) -> Result<(String, &'static str, &'static str), String> {
    let cleaned = raw_ext.trim().trim_start_matches('.').to_ascii_lowercase();
    let (kind, mime): (&'static str, &'static str) = match cleaned.as_str() {
        "png" => ("image", "image/png"),
        "jpg" | "jpeg" => ("image", "image/jpeg"),
        "webp" => ("image", "image/webp"),
        "gif" => ("image", "image/gif"),
        "avif" => ("image", "image/avif"),
        "heic" => ("image", "image/heic"),
        "svg" => ("image", "image/svg+xml"),
        "mp3" => ("audio", "audio/mpeg"),
        "m4a" => ("audio", "audio/mp4"),
        "aac" => ("audio", "audio/aac"),
        "wav" => ("audio", "audio/wav"),
        "ogg" => ("audio", "audio/ogg"),
        "opus" => ("audio", "audio/opus"),
        "flac" => ("audio", "audio/flac"),
        "weba" => ("audio", "audio/webm"),
        "mp4" => ("video", "video/mp4"),
        "m4v" => ("video", "video/x-m4v"),
        "mov" => ("video", "video/quicktime"),
        "webm" => ("video", "video/webm"),
        "ogv" => ("video", "video/ogg"),
        _ => return Err(format!("Unsupported media extension: .{cleaned}")),
    };

    if let Some(expected) = expected_kind {
        if expected != kind {
            return Err(format!(
                "Media extension .{cleaned} ({kind}) does not match expected kind '{expected}'"
            ));
        }
    }

    Ok((cleaned, kind, mime))
}

/// Parses `<asset_id>.<ext>` and validates both parts.
pub(crate) fn parse_media_filename(
    file_name: &str,
) -> Result<(String, String, &'static str, &'static str), String> {
    if file_name.contains('/') || file_name.contains('\\') || file_name.contains('\0') {
        return Err("Invalid media filename".to_string());
    }
    let (asset_id, ext) = file_name
        .rsplit_once('.')
        .ok_or_else(|| "Media filename must have an extension".to_string())?;
    validate_safe_id(asset_id, "asset_id")?;
    let (norm_ext, kind, mime) = normalize_and_validate_ext(ext, None)?;
    Ok((asset_id.to_string(), norm_ext, kind, mime))
}

pub(crate) fn build_qhmedia_url(program_id: &str, asset_id: &str, ext: &str) -> String {
    format!("qhmedia://localhost/{program_id}/{asset_id}.{ext}")
}

/// Resolves and canonical-verifies `<root>/<program_id>`.
pub(crate) fn resolve_program_dir(
    root: &Path,
    program_id: &str,
    create: bool,
) -> Result<PathBuf, String> {
    validate_safe_id(program_id, "program_id")?;
    fs::create_dir_all(root).map_err(|e| format!("Failed to create quiz-media root: {e}"))?;
    let canon_root =
        fs::canonicalize(root).map_err(|e| format!("Failed to canonicalize root: {e}"))?;
    let dir = canon_root.join(program_id);
    if create {
        fs::create_dir_all(&dir)
            .map_err(|e| format!("Failed to create program media directory: {e}"))?;
        let canon_dir = fs::canonicalize(&dir)
            .map_err(|e| format!("Failed to canonicalize program directory: {e}"))?;
        if !canon_dir.starts_with(&canon_root) || canon_dir == canon_root {
            return Err("Path traversal rejected".to_string());
        }
        return Ok(canon_dir);
    }
    if dir.exists() {
        let canon_dir = fs::canonicalize(&dir)
            .map_err(|e| format!("Failed to canonicalize program directory: {e}"))?;
        if !canon_dir.starts_with(&canon_root) || canon_dir == canon_root {
            return Err("Path traversal rejected".to_string());
        }
        return Ok(canon_dir);
    }
    Ok(dir)
}

#[tauri::command]
pub async fn pick_and_import_quiz_media(
    app: tauri::AppHandle,
    program_id: String,
    kind: String,
) -> Result<Option<QuizMediaFileMeta>, String> {
    validate_safe_id(&program_id, "program_id")?;
    let expected_kind = match kind.as_str() {
        "image" | "audio" | "video" => kind.clone(),
        _ => return Err(format!("Invalid quiz media kind: {kind}")),
    };

    #[cfg(target_os = "ios")]
    {
        let _ = (app, expected_kind);
        Ok(None)
    }

    #[cfg(not(target_os = "ios"))]
    {
        let (filter_name, exts): (&str, &[&str]) = match expected_kind.as_str() {
            "image" => (
                "Images",
                &["png", "jpg", "jpeg", "webp", "gif", "avif", "heic", "svg"],
            ),
            "audio" => (
                "Audio",
                &["mp3", "m4a", "aac", "wav", "ogg", "opus", "flac", "weba"],
            ),
            "video" => ("Video", &["mp4", "m4v", "mov", "webm", "ogv"]),
            _ => unreachable!(),
        };

        let picked = rfd::AsyncFileDialog::new()
            .add_filter(filter_name, exts)
            .pick_file()
            .await;

        let Some(handle) = picked else {
            return Ok(None);
        };

        let src_path = handle.path().to_path_buf();
        let original_name = src_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("media")
            .to_string();
        let raw_ext = src_path
            .extension()
            .and_then(|s| s.to_str())
            .ok_or_else(|| "Selected file has no extension".to_string())?;
        let (norm_ext, resolved_kind, mime_type) =
            normalize_and_validate_ext(raw_ext, Some(&expected_kind))?;

        let root = quiz_media_root(&app)?;
        let asset_id = Uuid::new_v4().to_string();

        let meta = tokio::task::spawn_blocking(move || -> Result<QuizMediaFileMeta, String> {
            let src_meta = fs::metadata(&src_path)
                .map_err(|e| format!("Failed to inspect selected file: {e}"))?;
            if !src_meta.is_file() {
                return Err("Selected path is not a regular file".to_string());
            }
            let byte_size = src_meta.len();
            if byte_size > MAX_MEDIA_ENTRY_BYTES {
                return Err(format!(
                    "Media file exceeds 250 MiB limit ({byte_size} bytes)"
                ));
            }

            let program_dir = resolve_program_dir(&root, &program_id, true)?;
            let dest_name = format!("{asset_id}.{norm_ext}");
            let dest_path = program_dir.join(&dest_name);
            fs::copy(&src_path, &dest_path)
                .map_err(|e| format!("Failed to copy media file: {e}"))?;

            Ok(QuizMediaFileMeta {
                id: asset_id.clone(),
                kind: resolved_kind.to_string(),
                url: build_qhmedia_url(&program_id, &asset_id, &norm_ext),
                mime_type: mime_type.to_string(),
                file_name: original_name,
                byte_size,
                ext: norm_ext,
            })
        })
        .await
        .map_err(|e| format!("Media import task failed: {e}"))??;

        Ok(Some(meta))
    }
}

#[tauri::command]
pub async fn begin_quiz_media_upload(
    app: tauri::AppHandle,
    state: tauri::State<'_, QuizMediaState>,
    program_id: String,
    asset_id: String,
    ext: String,
    expected_bytes: u64,
    file_name: Option<String>,
) -> Result<String, String> {
    validate_safe_id(&program_id, "program_id")?;
    validate_safe_id(&asset_id, "asset_id")?;
    if expected_bytes > MAX_MEDIA_ENTRY_BYTES {
        return Err(format!("Media size {expected_bytes} exceeds 250 MiB limit"));
    }
    let (norm_ext, kind, mime_type) = normalize_and_validate_ext(&ext, None)?;
    let root = quiz_media_root(&app)?;

    let (part_path, final_path) =
        tokio::task::spawn_blocking(move || -> Result<(PathBuf, PathBuf), String> {
            let program_dir = resolve_program_dir(&root, &program_id, true)?;
            let final_path = program_dir.join(format!("{asset_id}.{norm_ext}"));
            let part_path = program_dir.join(format!("{asset_id}.{norm_ext}.part"));
            fs::write(&part_path, [])
                .map_err(|e| format!("Failed to create temporary upload file: {e}"))?;
            Ok((part_path, final_path))
        })
        .await
        .map_err(|e| format!("Failed to prepare upload: {e}"))??;

    let final_file_name = file_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| {
            final_path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("media")
                .to_string()
        });
    let resolved_program_id = final_path
        .parent()
        .and_then(|p| p.file_name())
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid program directory".to_string())?
        .to_string();
    let final_stem = final_path
        .file_stem()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid asset filename".to_string())?
        .to_string();
    let final_ext = final_path
        .extension()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid asset extension".to_string())?
        .to_string();

    let token = Uuid::new_v4().to_string();
    let now = Instant::now();

    let mut stale_parts = Vec::new();
    {
        let mut uploads = state
            .uploads
            .lock()
            .map_err(|_| "Upload state lock poisoned".to_string())?;
        uploads.retain(|_, session| {
            let expired =
                !session.in_flight && now.duration_since(session.created_at) > UPLOAD_SESSION_TTL;
            if expired {
                stale_parts.push(session.part_path.clone());
            }
            !expired
        });
        uploads.insert(
            token.clone(),
            UploadSession {
                program_id: resolved_program_id,
                asset_id: final_stem,
                ext: final_ext,
                kind,
                mime_type,
                file_name: final_file_name,
                expected_bytes,
                bytes_written: 0,
                part_path,
                final_path,
                in_flight: false,
                created_at: now,
            },
        );
    }

    for stale in stale_parts {
        let _ = fs::remove_file(stale);
    }

    Ok(token)
}

#[tauri::command]
pub async fn write_quiz_media_chunk(
    state: tauri::State<'_, QuizMediaState>,
    request: Request<'_>,
) -> Result<(), String> {
    let headers = request.headers();
    let token = headers
        .get("x-upload-token")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Missing x-upload-token header".to_string())?
        .to_string();

    let offset: u64 = headers
        .get("x-chunk-offset")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "Missing x-chunk-offset header".to_string())?
        .trim()
        .parse()
        .map_err(|_| "Invalid x-chunk-offset header".to_string())?;

    let chunk_bytes: Vec<u8> = match request.body() {
        InvokeBody::Raw(bytes) => bytes.clone(),
        InvokeBody::Json(_) => {
            return Err("write_quiz_media_chunk requires a raw binary body".to_string());
        }
    };

    if chunk_bytes.len() > MAX_UPLOAD_CHUNK_BYTES {
        return Err(format!(
            "Upload chunk {} bytes exceeds 1 MiB limit",
            chunk_bytes.len()
        ));
    }
    let chunk_len = chunk_bytes.len() as u64;

    let part_path = {
        let mut uploads = state
            .uploads
            .lock()
            .map_err(|_| "Upload state lock poisoned".to_string())?;
        let session = uploads
            .get_mut(&token)
            .ok_or_else(|| "Unknown or expired upload token".to_string())?;
        if session.in_flight {
            return Err("Concurrent chunk write for same upload token is not allowed".to_string());
        }
        if offset != session.bytes_written {
            return Err(format!(
                "Chunk offset mismatch: expected {}, got {offset}",
                session.bytes_written
            ));
        }
        let next_total = session
            .bytes_written
            .checked_add(chunk_len)
            .ok_or_else(|| "Upload size overflow".to_string())?;
        if next_total > session.expected_bytes || next_total > MAX_MEDIA_ENTRY_BYTES {
            return Err("Upload exceeds expected byte size".to_string());
        }
        session.in_flight = true;
        session.part_path.clone()
    };

    let write_result = tokio::task::spawn_blocking(move || -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .open(&part_path)
            .map_err(|e| format!("Failed to open temporary upload file: {e}"))?;
        file.seek(SeekFrom::Start(offset))
            .map_err(|e| format!("Failed to seek temporary upload file: {e}"))?;
        file.write_all(&chunk_bytes)
            .map_err(|e| format!("Failed to write upload chunk: {e}"))?;
        Ok(())
    })
    .await
    .map_err(|e| format!("Upload chunk task failed: {e}"));

    let mut uploads = state
        .uploads
        .lock()
        .map_err(|_| "Upload state lock poisoned".to_string())?;
    if let Some(session) = uploads.get_mut(&token) {
        session.in_flight = false;
        match write_result {
            Ok(Ok(())) => {
                session.bytes_written += chunk_len;
                Ok(())
            }
            Ok(Err(err)) => Err(err),
            Err(err) => Err(err),
        }
    } else {
        Err("Upload session vanished during write".to_string())
    }
}

#[tauri::command]
pub async fn finish_quiz_media_upload(
    state: tauri::State<'_, QuizMediaState>,
    upload_token: String,
) -> Result<QuizMediaFileMeta, String> {
    let session = {
        let mut uploads = state
            .uploads
            .lock()
            .map_err(|_| "Upload state lock poisoned".to_string())?;
        if let Some(existing) = uploads.get(&upload_token) {
            if existing.in_flight {
                return Err("Upload chunk still in flight".to_string());
            }
        }
        uploads
            .remove(&upload_token)
            .ok_or_else(|| "Unknown or expired upload token".to_string())?
    };

    if session.bytes_written != session.expected_bytes {
        let _ = fs::remove_file(&session.part_path);
        return Err(format!(
            "Incomplete upload: expected {} bytes, received {}",
            session.expected_bytes, session.bytes_written
        ));
    }

    let part_path = session.part_path.clone();
    let final_path = session.final_path.clone();
    let expected_bytes = session.expected_bytes;

    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let meta = fs::metadata(&part_path)
            .map_err(|e| format!("Failed to inspect completed upload: {e}"))?;
        if meta.len() != expected_bytes || meta.len() > MAX_MEDIA_ENTRY_BYTES {
            let _ = fs::remove_file(&part_path);
            return Err("Uploaded file size verification failed".to_string());
        }
        fs::rename(&part_path, &final_path).map_err(|e| {
            let _ = fs::remove_file(&part_path);
            format!("Failed to finalize media file: {e}")
        })?;
        Ok(())
    })
    .await
    .map_err(|e| format!("Upload finalization task failed: {e}"))??;

    Ok(QuizMediaFileMeta {
        id: session.asset_id.clone(),
        kind: session.kind.to_string(),
        url: build_qhmedia_url(&session.program_id, &session.asset_id, &session.ext),
        mime_type: session.mime_type.to_string(),
        file_name: session.file_name,
        byte_size: session.expected_bytes,
        ext: session.ext,
    })
}

#[tauri::command]
pub async fn delete_quiz_media(
    app: tauri::AppHandle,
    program_id: String,
    asset_id: String,
) -> Result<(), String> {
    validate_safe_id(&program_id, "program_id")?;
    validate_safe_id(&asset_id, "asset_id")?;
    let root = quiz_media_root(&app)?;

    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let program_dir = resolve_program_dir(&root, &program_id, false)?;
        if !program_dir.exists() {
            return Ok(());
        }
        let prefix = format!("{asset_id}.");
        for entry in fs::read_dir(&program_dir)
            .map_err(|e| format!("Failed to read program media directory: {e}"))?
        {
            let entry = entry.map_err(|e| format!("Failed to read directory entry: {e}"))?;
            let name = entry.file_name();
            if let Some(name_str) = name.to_str() {
                if name_str.starts_with(&prefix) {
                    let path = entry.path();
                    if path.is_file() {
                        fs::remove_file(&path)
                            .map_err(|e| format!("Failed to remove media file: {e}"))?;
                    }
                }
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("Delete media task failed: {e}"))?
}

#[tauri::command]
pub async fn prune_quiz_media(
    app: tauri::AppHandle,
    program_id: String,
    keep_asset_ids: Vec<String>,
) -> Result<u32, String> {
    validate_safe_id(&program_id, "program_id")?;
    for id in &keep_asset_ids {
        validate_safe_id(id, "asset_id")?;
    }
    let keep_set: HashSet<String> = keep_asset_ids.into_iter().collect();
    let root = quiz_media_root(&app)?;

    tokio::task::spawn_blocking(move || -> Result<u32, String> {
        let program_dir = resolve_program_dir(&root, &program_id, false)?;
        if !program_dir.exists() {
            return Ok(0);
        }
        let mut deleted: u32 = 0;
        for entry in fs::read_dir(&program_dir)
            .map_err(|e| format!("Failed to read program media directory: {e}"))?
        {
            let entry = entry.map_err(|e| format!("Failed to read directory entry: {e}"))?;
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name_str) = entry.file_name().to_str().map(str::to_string) else {
                continue;
            };
            let is_part = name_str.ends_with(".part");
            let should_keep = if is_part {
                false
            } else if let Some((stem, _ext)) = name_str.rsplit_once('.') {
                keep_set.contains(stem)
            } else {
                false
            };
            if !should_keep {
                fs::remove_file(&path)
                    .map_err(|e| format!("Failed to prune unreferenced media file: {e}"))?;
                deleted += 1;
            }
        }
        Ok(deleted)
    })
    .await
    .map_err(|e| format!("Prune media task failed: {e}"))?
}

#[tauri::command]
pub async fn reconcile_quiz_media_dirs(
    app: tauri::AppHandle,
    valid_program_ids: Vec<String>,
) -> Result<u32, String> {
    for id in &valid_program_ids {
        validate_safe_id(id, "program_id")?;
    }
    let valid_set: HashSet<String> = valid_program_ids.into_iter().collect();
    let root = quiz_media_root(&app)?;

    tokio::task::spawn_blocking(move || -> Result<u32, String> {
        if !root.exists() {
            return Ok(0);
        }
        let canon_root =
            fs::canonicalize(&root).map_err(|e| format!("Failed to canonicalize root: {e}"))?;
        let mut deleted: u32 = 0;
        for entry in fs::read_dir(&canon_root)
            .map_err(|e| format!("Failed to read quiz-media directory: {e}"))?
        {
            let entry = entry.map_err(|e| format!("Failed to read directory entry: {e}"))?;
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let Some(dir_name) = entry.file_name().to_str().map(str::to_string) else {
                continue;
            };
            if !valid_set.contains(&dir_name) {
                let canon_child = fs::canonicalize(&path)
                    .map_err(|e| format!("Failed to canonicalize orphan dir: {e}"))?;
                if canon_child.starts_with(&canon_root) && canon_child != canon_root {
                    fs::remove_dir_all(&canon_child)
                        .map_err(|e| format!("Failed to delete orphan program dir: {e}"))?;
                    deleted += 1;
                }
            }
        }
        Ok(deleted)
    })
    .await
    .map_err(|e| format!("Reconcile media dirs task failed: {e}"))?
}

#[tauri::command]
pub async fn duplicate_quiz_media_dir(
    app: tauri::AppHandle,
    src_program_id: String,
    dst_program_id: String,
) -> Result<(), String> {
    validate_safe_id(&src_program_id, "src_program_id")?;
    validate_safe_id(&dst_program_id, "dst_program_id")?;
    if src_program_id == dst_program_id {
        return Err("Source and destination program IDs must differ".to_string());
    }
    let root = quiz_media_root(&app)?;

    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let src_dir = resolve_program_dir(&root, &src_program_id, false)?;
        if !src_dir.exists() {
            return Ok(());
        }
        let dst_dir = resolve_program_dir(&root, &dst_program_id, true)?;
        for entry in fs::read_dir(&src_dir)
            .map_err(|e| format!("Failed to read source media directory: {e}"))?
        {
            let entry = entry.map_err(|e| format!("Failed to read directory entry: {e}"))?;
            let src_file = entry.path();
            if !src_file.is_file() {
                continue;
            }
            let Some(name_str) = entry.file_name().to_str().map(str::to_string) else {
                continue;
            };
            if name_str.ends_with(".part") {
                continue;
            }
            if parse_media_filename(&name_str).is_err() {
                continue;
            }
            let dst_file = dst_dir.join(&name_str);
            fs::copy(&src_file, &dst_file)
                .map_err(|e| format!("Failed to copy media file {name_str}: {e}"))?;
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("Duplicate media dir task failed: {e}"))?
}
