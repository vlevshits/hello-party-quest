use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::Path;
#[cfg(target_os = "ios")]
use std::path::PathBuf;

#[cfg(target_os = "ios")]
use tauri::Manager;
use uuid::Uuid;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use super::{
    build_qhmedia_url, parse_media_filename, quiz_media_root, resolve_program_dir,
    validate_safe_id, QuizImportedBundle, QuizMediaFileMeta, MAX_ARCHIVE_ENTRIES,
    MAX_BUNDLE_UNCOMPRESSED_BYTES, MAX_MANIFEST_BYTES, MAX_MEDIA_ENTRY_BYTES,
};

#[cfg(target_os = "ios")]
type ShareCompletionCb =
    extern "C" fn(ctx: *mut std::ffi::c_void, completed: bool, error_ptr: *const std::ffi::c_char);

#[cfg(target_os = "ios")]
type PickerCompletionCb = extern "C" fn(
    ctx: *mut std::ffi::c_void,
    path_ptr: *const std::ffi::c_char,
    error_ptr: *const std::ffi::c_char,
);

#[cfg(target_os = "ios")]
extern "C" {
    fn ios_present_quiz_bundle_share(
        file_path: *const std::ffi::c_char,
        ctx: *mut std::ffi::c_void,
        callback: ShareCompletionCb,
    );
    fn ios_present_quiz_bundle_picker(ctx: *mut std::ffi::c_void, callback: PickerCompletionCb);
}

#[cfg(target_os = "ios")]
extern "C" fn on_ios_share_complete(
    ctx: *mut std::ffi::c_void,
    completed: bool,
    error_ptr: *const std::ffi::c_char,
) {
    if ctx.is_null() {
        return;
    }
    let tx =
        unsafe { Box::from_raw(ctx as *mut tokio::sync::oneshot::Sender<Result<bool, String>>) };
    let result = if !error_ptr.is_null() {
        let msg = unsafe { std::ffi::CStr::from_ptr(error_ptr) }
            .to_string_lossy()
            .into_owned();
        Err(msg)
    } else {
        Ok(completed)
    };
    let _ = tx.send(result);
}

#[cfg(target_os = "ios")]
extern "C" fn on_ios_picker_complete(
    ctx: *mut std::ffi::c_void,
    path_ptr: *const std::ffi::c_char,
    error_ptr: *const std::ffi::c_char,
) {
    if ctx.is_null() {
        return;
    }
    let tx = unsafe {
        Box::from_raw(ctx as *mut tokio::sync::oneshot::Sender<Result<Option<String>, String>>)
    };
    let result = if !error_ptr.is_null() {
        let msg = unsafe { std::ffi::CStr::from_ptr(error_ptr) }
            .to_string_lossy()
            .into_owned();
        Err(msg)
    } else if !path_ptr.is_null() {
        let path = unsafe { std::ffi::CStr::from_ptr(path_ptr) }
            .to_string_lossy()
            .into_owned();
        Ok(Some(path))
    } else {
        Ok(None)
    };
    let _ = tx.send(result);
}

pub(crate) fn sanitize_slug(raw: &str) -> String {
    let sanitized: String = raw
        .trim()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = sanitized.trim_matches('-');
    if trimmed.is_empty() {
        "quiz-pack".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

/// Validates a ZIP entry path and ensures it is either `"manifest.json"`, `"media/"`, or `"media/<asset_id>.<ext>"`.
pub(crate) fn validate_archive_entry_path(
    raw_name: &str,
    is_dir: bool,
) -> Result<ArchiveEntryKind, String> {
    if raw_name.is_empty()
        || raw_name.contains('\0')
        || raw_name.contains('\\')
        || raw_name.starts_with('/')
    {
        return Err(format!("Unsafe archive entry path: {raw_name}"));
    }

    if raw_name.as_bytes().get(1) == Some(&b':') {
        return Err(format!("Unsafe drive-prefixed archive entry: {raw_name}"));
    }

    let trimmed = raw_name.trim_end_matches('/');
    let parts: Vec<&str> = trimmed.split('/').collect();
    for seg in &parts {
        if seg.is_empty() || *seg == "." || *seg == ".." {
            return Err(format!(
                "Path traversal segment in archive entry: {raw_name}"
            ));
        }
    }

    if is_dir {
        if parts.as_slice() == ["media"] {
            return Ok(ArchiveEntryKind::MediaDir);
        }
        return Err(format!("Unexpected directory entry in archive: {raw_name}"));
    }

    if raw_name == "manifest.json" {
        return Ok(ArchiveEntryKind::Manifest);
    }

    if parts.len() == 2 && parts[0] == "media" {
        let file_name = parts[1];
        let (asset_id, ext, kind, mime_type) = parse_media_filename(file_name)?;
        return Ok(ArchiveEntryKind::MediaFile {
            file_name: file_name.to_string(),
            asset_id,
            ext,
            kind,
            mime_type,
        });
    }

    Err(format!("Disallowed archive entry path: {raw_name}"))
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum ArchiveEntryKind {
    Manifest,
    MediaDir,
    MediaFile {
        file_name: String,
        asset_id: String,
        ext: String,
        kind: &'static str,
        mime_type: &'static str,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ExportMediaRef {
    program_id: String,
    file_name: String,
}

fn collect_and_rewrite_qhmedia_refs(
    value: &mut serde_json::Value,
    out_refs: &mut Vec<ExportMediaRef>,
    seen_filenames: &mut HashSet<String>,
) -> Result<(), String> {
    match value {
        serde_json::Value::String(s) => {
            if let Some(rest) = s.strip_prefix("qhmedia://localhost/") {
                let mut parts = rest.split('/');
                if let (Some(pid), Some(fname), None) = (parts.next(), parts.next(), parts.next()) {
                    validate_safe_id(pid, "program_id")?;
                    let (_asset_id, _ext, _kind, _mime) = parse_media_filename(fname)?;
                    if !seen_filenames.contains(fname) {
                        seen_filenames.insert(fname.to_string());
                        out_refs.push(ExportMediaRef {
                            program_id: pid.to_string(),
                            file_name: fname.to_string(),
                        });
                    }
                    *s = format!("media/{fname}");
                }
            }
        }
        serde_json::Value::Array(items) => {
            for item in items {
                collect_and_rewrite_qhmedia_refs(item, out_refs, seen_filenames)?;
            }
        }
        serde_json::Value::Object(map) => {
            for (_, v) in map.iter_mut() {
                collect_and_rewrite_qhmedia_refs(v, out_refs, seen_filenames)?;
            }
        }
        _ => {}
    }
    Ok(())
}

fn rewrite_manifest_media_urls(
    value: &mut serde_json::Value,
    media_urls: &HashMap<String, String>,
) {
    match value {
        serde_json::Value::String(s) => {
            if let Some(resolved) = media_urls.get(s.as_str()) {
                *s = resolved.clone();
            }
        }
        serde_json::Value::Array(items) => {
            for item in items {
                rewrite_manifest_media_urls(item, media_urls);
            }
        }
        serde_json::Value::Object(map) => {
            for (_, v) in map.iter_mut() {
                rewrite_manifest_media_urls(v, media_urls);
            }
        }
        _ => {}
    }
}

fn validate_manifest_qhmedia_refs(
    value: &serde_json::Value,
    expected_program_id: &str,
) -> Result<(), String> {
    match value {
        serde_json::Value::String(s) => {
            let trimmed = s.trim();
            let lower = trimmed.to_ascii_lowercase();
            if lower.starts_with("qhmedia://") || lower.starts_with("http://qhmedia.localhost/") {
                let expected_prefix = format!("qhmedia://localhost/{expected_program_id}/");
                if !trimmed.starts_with(&expected_prefix) {
                    return Err(format!(
                        "Archive manifest contains foreign or malformed qhmedia reference: {trimmed}"
                    ));
                }
            }
        }
        serde_json::Value::Array(items) => {
            for item in items {
                validate_manifest_qhmedia_refs(item, expected_program_id)?;
            }
        }
        serde_json::Value::Object(map) => {
            for v in map.values() {
                validate_manifest_qhmedia_refs(v, expected_program_id)?;
            }
        }
        _ => {}
    }
    Ok(())
}

fn write_qhquiz_archive(
    dest_path: &Path,
    media_root: &Path,
    manifest_bytes: &[u8],
    media_refs: &[ExportMediaRef],
) -> Result<(), String> {
    if 1 + media_refs.len() > MAX_ARCHIVE_ENTRIES {
        return Err("Archive exceeds maximum entry count (500)".to_string());
    }

    let file = File::create(dest_path).map_err(|e| format!("Failed to create bundle file: {e}"))?;
    let writer = BufWriter::new(file);
    let mut zip = ZipWriter::new(writer);

    let mut total_uncompressed: u64 = manifest_bytes.len() as u64;
    if total_uncompressed > MAX_BUNDLE_UNCOMPRESSED_BYTES {
        return Err("Bundle exceeds 1 GiB uncompressed limit".to_string());
    }

    let manifest_opts =
        SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    zip.start_file("manifest.json", manifest_opts)
        .map_err(|e| format!("Failed to start manifest.json in archive: {e}"))?;
    zip.write_all(manifest_bytes)
        .map_err(|e| format!("Failed to write manifest.json: {e}"))?;

    let media_opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    for media_ref in media_refs {
        let program_dir = resolve_program_dir(media_root, &media_ref.program_id, false)?;
        let src_path = program_dir.join(&media_ref.file_name);
        let canon_src = fs::canonicalize(&src_path).map_err(|e| {
            format!(
                "Referenced media file missing ({}/{}): {e}",
                media_ref.program_id, media_ref.file_name
            )
        })?;
        if !canon_src.starts_with(&program_dir) || !canon_src.is_file() {
            return Err("Invalid media source path during export".to_string());
        }

        let meta =
            fs::metadata(&canon_src).map_err(|e| format!("Failed to read media metadata: {e}"))?;
        let entry_size = meta.len();
        if entry_size > MAX_MEDIA_ENTRY_BYTES {
            return Err(format!(
                "Media file {} exceeds 250 MiB limit",
                media_ref.file_name
            ));
        }
        total_uncompressed = total_uncompressed
            .checked_add(entry_size)
            .ok_or_else(|| "Bundle size overflow".to_string())?;
        if total_uncompressed > MAX_BUNDLE_UNCOMPRESSED_BYTES {
            return Err("Bundle exceeds 1 GiB uncompressed limit".to_string());
        }

        zip.start_file(format!("media/{}", media_ref.file_name), media_opts)
            .map_err(|e| format!("Failed to add media entry: {e}"))?;
        let mut src_file = BufReader::new(
            File::open(&canon_src).map_err(|e| format!("Failed to open media file: {e}"))?,
        );
        std::io::copy(&mut src_file, &mut zip)
            .map_err(|e| format!("Failed to stream media file into archive: {e}"))?;
    }

    zip.finish()
        .map_err(|e| format!("Failed to finalize .qhquiz archive: {e}"))?;
    Ok(())
}

pub(crate) fn extract_qhquiz_archive(
    archive_path: &Path,
    media_root: &Path,
) -> Result<QuizImportedBundle, String> {
    let file =
        File::open(archive_path).map_err(|e| format!("Failed to open .qhquiz archive: {e}"))?;
    let mut archive = ZipArchive::new(BufReader::new(file))
        .map_err(|e| format!("Invalid .qhquiz ZIP archive: {e}"))?;

    if archive.len() > MAX_ARCHIVE_ENTRIES {
        return Err(format!(
            "Archive contains {} entries (max {MAX_ARCHIVE_ENTRIES})",
            archive.len()
        ));
    }

    let new_program_id = Uuid::new_v4().to_string();
    let target_dir = resolve_program_dir(media_root, &new_program_id, true)?;

    let extract_res = (|| -> Result<QuizImportedBundle, String> {
        let mut manifest_val: Option<serde_json::Value> = None;
        let mut media_list: Vec<QuizMediaFileMeta> = Vec::new();
        let mut media_urls: HashMap<String, String> = HashMap::new();
        let mut total_uncompressed: u64 = 0;

        for idx in 0..archive.len() {
            let mut entry = archive
                .by_index(idx)
                .map_err(|e| format!("Failed to read archive entry #{idx}: {e}"))?;

            if entry.is_symlink() {
                return Err(format!(
                    "Symlinks are forbidden in .qhquiz: {}",
                    entry.name()
                ));
            }

            let kind = validate_archive_entry_path(entry.name(), entry.is_dir())?;
            match kind {
                ArchiveEntryKind::MediaDir => continue,
                ArchiveEntryKind::Manifest => {
                    if manifest_val.is_some() {
                        return Err("Duplicate manifest.json in archive".to_string());
                    }
                    if entry.size() > MAX_MANIFEST_BYTES as u64 {
                        return Err("manifest.json exceeds 10 MiB limit".to_string());
                    }
                    let mut buf = Vec::new();
                    (&mut entry)
                        .take((MAX_MANIFEST_BYTES + 1) as u64)
                        .read_to_end(&mut buf)
                        .map_err(|e| format!("Failed to read manifest.json: {e}"))?;
                    if buf.len() > MAX_MANIFEST_BYTES {
                        return Err("manifest.json exceeds 10 MiB limit".to_string());
                    }
                    total_uncompressed = total_uncompressed
                        .checked_add(buf.len() as u64)
                        .ok_or_else(|| "Archive uncompressed size overflow".to_string())?;
                    if total_uncompressed > MAX_BUNDLE_UNCOMPRESSED_BYTES {
                        return Err("Archive exceeds 1 GiB uncompressed limit".to_string());
                    }
                    let parsed: serde_json::Value = serde_json::from_slice(&buf)
                        .map_err(|e| format!("Invalid JSON in manifest.json: {e}"))?;
                    if !parsed.is_object() {
                        return Err("manifest.json root must be a JSON object".to_string());
                    }
                    manifest_val = Some(parsed);
                }
                ArchiveEntryKind::MediaFile {
                    file_name,
                    asset_id,
                    ext,
                    kind,
                    mime_type,
                } => {
                    if entry.size() > MAX_MEDIA_ENTRY_BYTES {
                        return Err(format!("Media entry {file_name} exceeds 250 MiB limit"));
                    }
                    let dest_path = target_dir.join(&file_name);
                    if dest_path.parent() != Some(target_dir.as_path()) {
                        return Err("Canonical destination mismatch".to_string());
                    }
                    let mut out_file = BufWriter::new(File::create(&dest_path).map_err(|e| {
                        format!("Failed to create extracted media {file_name}: {e}")
                    })?);
                    let mut limited_reader = (&mut entry).take(MAX_MEDIA_ENTRY_BYTES + 1);
                    let copied = std::io::copy(&mut limited_reader, &mut out_file)
                        .map_err(|e| format!("Failed to extract {file_name}: {e}"))?;
                    out_file
                        .flush()
                        .map_err(|e| format!("Failed to flush {file_name}: {e}"))?;
                    if copied > MAX_MEDIA_ENTRY_BYTES {
                        return Err(format!("Media entry {file_name} exceeds 250 MiB limit"));
                    }
                    let canon_dest = fs::canonicalize(&dest_path)
                        .map_err(|e| format!("Failed to verify extracted path: {e}"))?;
                    if !canon_dest.starts_with(&target_dir) {
                        return Err("Extracted media path escaped target directory".to_string());
                    }

                    total_uncompressed = total_uncompressed
                        .checked_add(copied)
                        .ok_or_else(|| "Archive uncompressed size overflow".to_string())?;
                    if total_uncompressed > MAX_BUNDLE_UNCOMPRESSED_BYTES {
                        return Err("Archive exceeds 1 GiB uncompressed limit".to_string());
                    }

                    let url = build_qhmedia_url(&new_program_id, &asset_id, &ext);
                    media_urls.insert(format!("media/{file_name}"), url.clone());
                    media_list.push(QuizMediaFileMeta {
                        id: asset_id,
                        kind: kind.to_string(),
                        url,
                        mime_type: mime_type.to_string(),
                        file_name,
                        byte_size: copied,
                        ext,
                    });
                }
            }
        }

        let mut manifest =
            manifest_val.ok_or_else(|| "Archive is missing manifest.json".to_string())?;
        rewrite_manifest_media_urls(&mut manifest, &media_urls);
        validate_manifest_qhmedia_refs(&manifest, &new_program_id)?;

        Ok(QuizImportedBundle {
            program_id: new_program_id,
            manifest,
            media: media_list,
            media_urls,
        })
    })();

    if extract_res.is_err() {
        let _ = fs::remove_dir_all(&target_dir);
    }

    extract_res
}

#[tauri::command]
pub async fn export_quiz_bundle(
    app: tauri::AppHandle,
    program_json: String,
    slug: String,
) -> Result<bool, String> {
    if program_json.len() > MAX_MANIFEST_BYTES {
        return Err("Program JSON exceeds 10 MiB manifest limit".to_string());
    }

    let mut parsed: serde_json::Value =
        serde_json::from_str(&program_json).map_err(|e| format!("Invalid program JSON: {e}"))?;
    if !parsed.is_object() {
        return Err("Program JSON must be an object".to_string());
    }

    let mut media_refs = Vec::new();
    let mut seen_filenames = HashSet::new();
    collect_and_rewrite_qhmedia_refs(&mut parsed, &mut media_refs, &mut seen_filenames)?;

    let manifest_obj = if parsed.get("schemaVersion").is_some() && parsed.get("program").is_some() {
        parsed
    } else {
        serde_json::json!({
            "schemaVersion": "1.0",
            "program": parsed,
        })
    };

    let manifest_bytes = serde_json::to_vec_pretty(&manifest_obj)
        .map_err(|e| format!("Failed to serialize manifest.json: {e}"))?;
    if manifest_bytes.len() > MAX_MANIFEST_BYTES {
        return Err("Serialized manifest.json exceeds 10 MiB limit".to_string());
    }

    let safe_slug = sanitize_slug(&slug);
    let media_root = quiz_media_root(&app)?;

    #[cfg(not(target_os = "ios"))]
    {
        let file_name = format!("{safe_slug}.qhquiz");
        let picked = rfd::AsyncFileDialog::new()
            .set_file_name(&file_name)
            .add_filter("Quest Hub Quiz Pack", &["qhquiz"])
            .save_file()
            .await;

        let Some(handle) = picked else {
            return Ok(false);
        };
        let dest_path = handle.path().to_path_buf();

        tokio::task::spawn_blocking(move || {
            write_qhquiz_archive(&dest_path, &media_root, &manifest_bytes, &media_refs)
        })
        .await
        .map_err(|e| format!("Export bundle task failed: {e}"))??;

        Ok(true)
    }

    #[cfg(target_os = "ios")]
    {
        let temp_dir = app
            .path()
            .temp_dir()
            .map_err(|e| format!("Failed to resolve iOS temp dir: {e}"))?;
        let export_dir = temp_dir.join("quiz-export");
        fs::create_dir_all(&export_dir)
            .map_err(|e| format!("Failed to create export temp dir: {e}"))?;
        let temp_zip_path: PathBuf =
            export_dir.join(format!("{safe_slug}-{}.qhquiz", Uuid::new_v4()));
        let write_path = temp_zip_path.clone();

        tokio::task::spawn_blocking(move || {
            write_qhquiz_archive(&write_path, &media_root, &manifest_bytes, &media_refs)
        })
        .await
        .map_err(|e| {
            let _ = fs::remove_file(&temp_zip_path);
            format!("Export bundle task failed: {e}")
        })?
        .inspect_err(|_| {
            let _ = fs::remove_file(&temp_zip_path);
        })?;

        let path_str = temp_zip_path
            .to_str()
            .ok_or_else(|| "Invalid temp export path".to_string())?;
        let c_path = std::ffi::CString::new(path_str)
            .map_err(|_| "Invalid NUL byte in temp export path".to_string())?;

        let (tx, rx) = tokio::sync::oneshot::channel::<Result<bool, String>>();
        let ctx = Box::into_raw(Box::new(tx)) as *mut std::ffi::c_void;
        unsafe {
            ios_present_quiz_bundle_share(c_path.as_ptr(), ctx, on_ios_share_complete);
        }

        let res = rx
            .await
            .map_err(|_| "iOS share sheet channel closed unexpectedly".to_string())?;
        let _ = fs::remove_file(&temp_zip_path);
        res
    }
}

#[tauri::command]
pub async fn import_quiz_bundle(
    app: tauri::AppHandle,
) -> Result<Option<QuizImportedBundle>, String> {
    let media_root = quiz_media_root(&app)?;

    #[cfg(not(target_os = "ios"))]
    {
        let picked = rfd::AsyncFileDialog::new()
            .add_filter("Quest Hub Quiz Pack", &["qhquiz", "zip"])
            .pick_file()
            .await;

        let Some(handle) = picked else {
            return Ok(None);
        };
        let archive_path = handle.path().to_path_buf();

        let bundle =
            tokio::task::spawn_blocking(move || extract_qhquiz_archive(&archive_path, &media_root))
                .await
                .map_err(|e| format!("Import bundle task failed: {e}"))??;

        Ok(Some(bundle))
    }

    #[cfg(target_os = "ios")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel::<Result<Option<String>, String>>();
        let ctx = Box::into_raw(Box::new(tx)) as *mut std::ffi::c_void;
        unsafe {
            ios_present_quiz_bundle_picker(ctx, on_ios_picker_complete);
        }

        let picked_path = rx
            .await
            .map_err(|_| "iOS document picker channel closed unexpectedly".to_string())??;

        let Some(path_str) = picked_path else {
            return Ok(None);
        };
        let archive_path = PathBuf::from(&path_str);
        let cleanup_path = archive_path.clone();

        let res =
            tokio::task::spawn_blocking(move || extract_qhquiz_archive(&archive_path, &media_root))
                .await
                .map_err(|e| format!("Import bundle task failed: {e}"));

        let _ = fs::remove_file(&cleanup_path);

        match res {
            Ok(Ok(bundle)) => Ok(Some(bundle)),
            Ok(Err(err)) => Err(err),
            Err(err) => Err(err),
        }
    }
}

#[cfg(test)]
#[path = "bundle_tests.rs"]
mod tests;
