---
name: release-ipad
description: Bump version and build signed iPad/iOS release IPA and Xcode archive for Quest Hub. Triggers on requests to release iPad, build iPad release, bump version and release, or /release-ipad.
license: MIT
metadata:
  author: quest-hub-skills
  version: "1.0.0"
---

# Quest Hub iPad Release Skill (`/release-ipad`)

This skill defines the complete pipeline for incrementing the project version, generating the Xcode project, compiling frontend assets, building the signed iPadOS release IPA (`.ipa`), and optionally deploying directly to Valentin's physical iPad Mini.

---

## 1. Quick Execution

You can run the end-to-end release pipeline with the helper script:

```bash
# Automated patch bump (e.g., 0.1.4 -> 0.1.5) and full signed release build
./.agents/skills/release-ipad/scripts/release-ipad.sh

# Or specify an explicit version or increment type:
./.agents/skills/release-ipad/scripts/release-ipad.sh minor     # 0.1.4 -> 0.2.0
./.agents/skills/release-ipad/scripts/release-ipad.sh major     # 0.1.4 -> 1.0.0
./.agents/skills/release-ipad/scripts/release-ipad.sh 0.2.1     # Explicit target
```

---

## 2. Step-by-Step Standard Workflow

If running manually or inspecting each stage, follow these sequential steps:

### Step 2.0: Pre-Flight Checks
```bash
cd host-app && npm run build && cd ..          # tsc + vite must be clean
cd host-app/src-tauri && cargo check && cd ../..
./scripts/check-memory-bank.sh                 # memory bank links must resolve
```
After the release, record the new version in `docs/memory-bank/active-context.md` (via `memory-bank-curator`, or as a trivial one-line edit).

### Step 2.1: Synchronize Version Bumps
Version numbers must stay strictly synchronized across all 6 configuration files:
1. `host-app/package.json` (`"version": "X.Y.Z"`)
2. `host-app/package-lock.json` (`"version": "X.Y.Z"` in root and `packages[""]`)
3. `host-app/src-tauri/tauri.conf.json` (`"version": "X.Y.Z"`)
4. `host-app/src-tauri/Cargo.toml` (`[package] version = "X.Y.Z"`)
5. `host-app/src-tauri/gen/apple/project.yml` (`CFBundleShortVersionString` and `CFBundleVersion`)
6. `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist` (`CFBundleShortVersionString` and `CFBundleVersion`)

> [!TIP]
> Use the automated sync script to avoid missing files:
> ```bash
> node .agents/skills/release-ipad/scripts/bump-version.js [patch | minor | major | <version>]
> ```

### Step 2.2: Regenerate Xcode Project
Run `xcodegen` to apply the updated version settings into `quest-hub.xcodeproj`:
```bash
cd host-app/src-tauri/gen/apple && xcodegen generate
```

### Step 2.3: Compile Frontend Assets & Verify Type Safety
Validate TypeScript and build production assets into `dist/`:
```bash
cd host-app && npm run build
```

### Step 2.4: Build Signed iOS / iPad Release Bundle
Build the signed IPA archive:
```bash
cd host-app && npx tauri ios build
```

---

## 3. Artifact Locations

Upon completion of `npx tauri ios build`, the following artifacts are generated:

| Artifact | Path | Description |
| :--- | :--- | :--- |
| **Signed IPA** | `host-app/src-tauri/gen/apple/build/arm64/Hello Party Quest.ipa` | Standalone packaged app from `tauri ios build` |
| **App Store IPA** | `host-app/src-tauri/gen/apple/build/appstore/Hello Party Quest.ipa` | Mirrored `app-store-connect` export folder for Transporter / TestFlight upload |
| **Xcode Archive** | `host-app/src-tauri/gen/apple/build/quest-hub_iOS.xcarchive` | Full archive with dSYMs and App Store Connect signing |
| **Release App Bundle** | `~/Library/Developer/Xcode/DerivedData/quest-hub-*/Build/Products/release-iphoneos/Hello Party Quest.app` | Compiled release Mach-O app bundle |

---

## 4. Physical iPad Deployment (iPad Mini)

* **Target Physical Device UDID**: `3B22CF7A-6C0D-57FB-A276-E7E4995C6A87` (Valentin’s iPad Mini)
* **DerivedData Path**: `~/Library/Developer/Xcode/DerivedData/quest-hub-fptylcwrfaomobcmelrnrsmetjku/Build/Products/release-iphoneos/Hello Party Quest.app`

### Install Release Build:
```bash
xcrun devicectl device install app \
  --device "3B22CF7A-6C0D-57FB-A276-E7E4995C6A87" \
  "$HOME/Library/Developer/Xcode/DerivedData/quest-hub-fptylcwrfaomobcmelrnrsmetjku/Build/Products/release-iphoneos/Hello Party Quest.app"
```

### Launch Process on Device:
```bash
xcrun devicectl device process launch \
  --device "3B22CF7A-6C0D-57FB-A276-E7E4995C6A87" \
  com.levshitsvv.quest-hub
```

---

## 5. Critical Verification Rules

1. **Verify DerivedData Target**:
   - `npx tauri ios run` targets `debug-iphoneos`.
   - `npx tauri ios build` targets `release-iphoneos`.
   - Always run `ls -ld` on the target `.app` bundle to confirm the timestamp matches the latest build before installing with `devicectl`.
2. **Never Ignore Type Errors**:
   - Do not invoke `npx tauri ios build` if `npm run build` (`tsc && vite build`) reports compilation or unused variable errors.
3. **CoreBluetooth & WebView Rule**:
   - Ensure native Swift and webview listeners stay synchronized per [`../../rules/ios-deployment.md`](../../rules/ios-deployment.md).
