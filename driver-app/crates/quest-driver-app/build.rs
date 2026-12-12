use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=build.rs");

    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }

    embed_windows_resources();
}

fn embed_windows_resources() {
    let manifest_dir =
        PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR must be set"));
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR must be set"));
    let ico_path = manifest_dir
        .join("..")
        .join("..")
        .join("packaging")
        .join("windows")
        .join("AppIcon.ico");

    println!("cargo:rerun-if-changed={}", ico_path.display());

    if !ico_path.is_file() {
        panic!(
            "Windows icon file missing at {} (run driver-app/packaging/macos/generate_icon.py)",
            ico_path.display()
        );
    }

    let pkg_version = env::var("CARGO_PKG_VERSION").unwrap_or_else(|_| "0.1.0".to_string());
    let (maj, min, pat) = parse_semver_triplet(&pkg_version);
    let escaped_ico = ico_path.to_string_lossy().replace('\\', "\\\\");

    // Resource ID 1 matches GPUI's `LoadImageW(..., PCWSTR(1 as _), IMAGE_ICON, ...)`
    // so both Explorer thumbnails/shortcuts and the live window titlebar/taskbar get AppIcon.ico.
    let rc_content = format!(
        r#"1 ICON "{escaped_ico}"

1 VERSIONINFO
FILEVERSION {maj},{min},{pat},0
PRODUCTVERSION {maj},{min},{pat},0
FILEFLAGSMASK 0x3fL
FILEFLAGS 0x0L
FILEOS 0x40004L
FILETYPE 0x1L
FILESUBTYPE 0x0L
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "040904B0"
    BEGIN
      VALUE "CompanyName", "Quest Hub Contributors\0"
      VALUE "FileDescription", "Quest Hub Hardware Driver\0"
      VALUE "FileVersion", "{pkg_version}\0"
      VALUE "InternalName", "quest-driver\0"
      VALUE "LegalCopyright", "MIT License\0"
      VALUE "ProductName", "Quest Hub Driver\0"
      VALUE "ProductVersion", "{pkg_version}\0"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x0409, 1200
  END
END
"#
    );

    let rc_path = out_dir.join("quest-driver.rc");
    let res_path = out_dir.join("quest-driver.res");
    fs::write(&rc_path, rc_content).expect("failed to write quest-driver.rc");

    let rc_exe = find_rc_exe().unwrap_or_else(|| {
        panic!("Could not locate Windows SDK rc.exe to compile Win32 icon resources")
    });

    let status = Command::new(&rc_exe)
        .arg("/nologo")
        .arg("/fo")
        .arg(&res_path)
        .arg(&rc_path)
        .status()
        .unwrap_or_else(|e| panic!("failed to spawn {}: {e}", rc_exe.display()));

    if !status.success() {
        panic!("{} failed with status {status}", rc_exe.display());
    }

    println!("cargo:rustc-link-arg-bins={}", res_path.display());
}

fn parse_semver_triplet(raw: &str) -> (u16, u16, u16) {
    let core = raw.split(['-', '+']).next().unwrap_or("0.1.0");
    let mut parts = core.split('.');
    let parse_part = |s: Option<&str>| s.and_then(|v| v.parse::<u16>().ok()).unwrap_or(0);
    (
        parse_part(parts.next()),
        parse_part(parts.next()),
        parse_part(parts.next()),
    )
}

fn find_rc_exe() -> Option<PathBuf> {
    if let Ok(explicit) = env::var("RC") {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            let p = PathBuf::from(trimmed);
            if p.is_file() {
                return Some(p);
            }
        }
    }

    if let Some(path_var) = env::var_os("PATH") {
        for dir in env::split_paths(&path_var) {
            let candidate = dir.join("rc.exe");
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    let sdk_arch = match env::var("CARGO_CFG_TARGET_ARCH").as_deref() {
        Ok("aarch64") => "arm64",
        Ok("x86") => "x86",
        _ => "x64",
    };

    let mut kit_roots: Vec<PathBuf> = Vec::new();
    for env_key in ["ProgramFiles(x86)", "ProgramFiles"] {
        if let Ok(root) = env::var(env_key) {
            kit_roots.push(Path::new(&root).join("Windows Kits").join("10").join("bin"));
        }
    }
    kit_roots.push(PathBuf::from(r"C:\Program Files (x86)\Windows Kits\10\bin"));
    kit_roots.push(PathBuf::from(r"C:\Program Files\Windows Kits\10\bin"));

    for bin_root in kit_roots {
        let Ok(entries) = fs::read_dir(&bin_root) else {
            continue;
        };
        let mut versions: Vec<PathBuf> = entries
            .filter_map(Result::ok)
            .map(|e| e.path())
            .filter(|p| p.is_dir())
            .collect();
        versions.sort();
        versions.reverse();

        for ver_dir in versions {
            let arch_candidate = ver_dir.join(sdk_arch).join("rc.exe");
            if arch_candidate.is_file() {
                return Some(arch_candidate);
            }
            let flat_candidate = ver_dir.join("rc.exe");
            if flat_candidate.is_file() {
                return Some(flat_candidate);
            }
        }
    }

    None
}
