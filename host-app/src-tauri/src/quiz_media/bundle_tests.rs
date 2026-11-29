use super::*;

#[test]
fn validate_archive_entry_path_guards_zip_slip() {
    assert_eq!(
        validate_archive_entry_path("manifest.json", false),
        Ok(ArchiveEntryKind::Manifest)
    );
    assert_eq!(
        validate_archive_entry_path("media/", true),
        Ok(ArchiveEntryKind::MediaDir)
    );
    assert!(matches!(
        validate_archive_entry_path("media/asset-1.mp4", false),
        Ok(ArchiveEntryKind::MediaFile { .. })
    ));

    for bad in [
        "../manifest.json",
        "media/../../etc/passwd.png",
        "/manifest.json",
        "media\\asset.png",
        "media/asset.html",
        "media/sub/asset.png",
        "C:manifest.json",
        "other/file.json",
        "index.html",
        "media/a\0b.png",
    ] {
        assert!(
            validate_archive_entry_path(bad, false).is_err(),
            "expected zip-slip rejection for {bad}"
        );
    }
}

#[test]
fn export_and_import_round_trip_rewrites_urls() {
    let temp_base = std::env::temp_dir().join(format!("qh-bundle-test-{}", Uuid::new_v4()));
    let media_root = temp_base.join("quiz-media");
    let prog_id = "prog-src-1";
    let prog_dir = resolve_program_dir(&media_root, prog_id, true).unwrap();
    let asset_file = "asset-1.png";
    let png_bytes = b"\x89PNG\r\n\x1a\nfake-png-bytes";
    fs::write(prog_dir.join(asset_file), png_bytes).unwrap();

    let raw_program = serde_json::json!({
        "id": prog_id,
        "title": "Demo",
        "slides": [{
            "id": "s1",
            "type": "question",
            "media": {
                "id": "asset-1",
                "source": "local",
                "url": "qhmedia://localhost/prog-src-1/asset-1.png"
            }
        }]
    });

    let mut rewritten = raw_program.clone();
    let mut refs = Vec::new();
    let mut seen = HashSet::new();
    collect_and_rewrite_qhmedia_refs(&mut rewritten, &mut refs, &mut seen).unwrap();
    assert_eq!(refs.len(), 1);
    assert_eq!(rewritten["slides"][0]["media"]["url"], "media/asset-1.png");

    let manifest_obj = serde_json::json!({
        "schemaVersion": "1.0",
        "program": rewritten
    });
    let manifest_bytes = serde_json::to_vec(&manifest_obj).unwrap();
    let archive_path = temp_base.join("test.qhquiz");
    write_qhquiz_archive(&archive_path, &media_root, &manifest_bytes, &refs).unwrap();

    let imported = extract_qhquiz_archive(&archive_path, &media_root).unwrap();
    assert_ne!(imported.program_id, prog_id);
    assert_eq!(imported.media.len(), 1);
    let expected_url = format!("qhmedia://localhost/{}/asset-1.png", imported.program_id);
    assert_eq!(imported.media[0].url, expected_url);
    assert_eq!(
        imported.manifest["program"]["slides"][0]["media"]["url"],
        expected_url
    );

    let extracted_bytes = fs::read(media_root.join(&imported.program_id).join(asset_file)).unwrap();
    assert_eq!(extracted_bytes, png_bytes);

    let _ = fs::remove_dir_all(&temp_base);
}

#[test]
fn extract_rejects_symlinks_and_cleans_up() {
    let temp_base = std::env::temp_dir().join(format!("qh-symlink-test-{}", Uuid::new_v4()));
    let media_root = temp_base.join("quiz-media");
    fs::create_dir_all(&media_root).unwrap();
    let archive_path = temp_base.join("bad.qhquiz");

    {
        let file = File::create(&archive_path).unwrap();
        let mut zip = ZipWriter::new(file);
        let opts = SimpleFileOptions::default().unix_permissions(0o120777);
        zip.start_file("media/evil.png", opts).unwrap();
        zip.write_all(b"/etc/passwd").unwrap();
        zip.finish().unwrap();
    }

    let res = extract_qhquiz_archive(&archive_path, &media_root);
    assert!(res.is_err());
    let remaining: Vec<_> = fs::read_dir(&media_root).unwrap().collect();
    assert!(remaining.is_empty(), "failed import must clean up dir");

    let _ = fs::remove_dir_all(&temp_base);
}

#[test]
fn extract_rejects_foreign_qhmedia_references() {
    let temp_base = std::env::temp_dir().join(format!("qh-foreign-ref-test-{}", Uuid::new_v4()));
    let media_root = temp_base.join("quiz-media");
    fs::create_dir_all(&media_root).unwrap();

    for bad_url in [
        "qhmedia://localhost/victim-program/secret.png",
        "QHMEDIA://localhost/victim-program/secret.png",
        "http://qhmedia.localhost/victim-program/secret.png",
    ] {
        let archive_path = temp_base.join("foreign.qhquiz");
        let file = File::create(&archive_path).unwrap();
        let mut zip = ZipWriter::new(file);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        let manifest = serde_json::json!({
            "schemaVersion": "1.0",
            "program": {
                "id": "p1",
                "slides": [{
                    "id": "s1",
                    "media": {
                        "url": bad_url
                    }
                }]
            }
        });
        zip.start_file("manifest.json", opts).unwrap();
        zip.write_all(&serde_json::to_vec(&manifest).unwrap())
            .unwrap();
        zip.finish().unwrap();

        let res = extract_qhquiz_archive(&archive_path, &media_root);
        assert!(res.is_err(), "expected rejection for {bad_url}");
        let remaining: Vec<_> = fs::read_dir(&media_root).unwrap().collect();
        assert!(remaining.is_empty(), "failed import must clean up dir");
    }

    let _ = fs::remove_dir_all(&temp_base);
}
