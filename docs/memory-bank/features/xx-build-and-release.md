# xx — Build & Release — Implementation Memory

**Docs:** [04 Setup & Build](../../en/04_setup_and_build.md) · **Status:** implemented

## 1. Summary
Build, test, validation, and release pipelines for the **Quest Hub Multi-Device Platform** (`driver-app/` + `firmware/` + `examples/boop-bash/`).

## 2. Code Map
| Layer | Location | Notes |
| :--- | :--- | :--- |
| Driver CI/CD | `.github/workflows/driver-release.yml` | Builds macOS `.dmg` + Windows `.msi` + `quest-driver-skill.zip` |
| Driver packaging | `driver-app/packaging/macos/`, `driver-app/packaging/windows/` | `.app`/`.dmg` (`build-dmg.sh`) and `.msi` (`build-msi.ps1`, `quest-driver.wxs`) |
| Firmware CI/CD | `.github/workflows/firmware-release.yml` | Builds & validates all 4 ESP32 firmwares (`receiver`, `button-box`, `toy-bomb`, `quest-box`) + SHA-256 sums |
| Firmware local build | `scripts/build-all-firmware.sh` | Builds all 4 PlatformIO projects and validates `0xE9` + `<= 1,966,080` bytes |
| Phone UI codegen | `scripts/gen-phone-ui-header.py` | Gzips `driver-app/crates/quest-driver-core/assets/remote.html` → `firmware/receiver/src/phone_ui.h` (< 8192 B) |
| Memory bank check | `scripts/check-memory-bank.sh` | Enforces relative Markdown links and valid repo-relative path references |
| Example game | `examples/boop-bash/package.json` | `npm run build` (`tsc --noEmit && vite build`) |

## 3. Verification Commands
```bash
cargo clippy --all-targets --workspace --manifest-path driver-app/Cargo.toml -- -D warnings
cargo test --workspace --manifest-path driver-app/Cargo.toml
./scripts/build-all-firmware.sh
python3 scripts/gen-phone-ui-header.py
npm --prefix examples/boop-bash run build
./scripts/check-memory-bank.sh
```

_Last curated: 2027-01-02 (Phase 1 monorepo cleanup & multi-device firmware foundation)_
