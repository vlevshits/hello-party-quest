# xx — Build, Release & Website — Implementation Memory

**Docs:** [04 Setup & Build](../../en/04_setup_and_build.md) · [RU](../../ru/04_setup_and_build.md) · **Skill:** `.agents/skills/release-ipad/SKILL.md` · **Rules:** `.agents/rules/ios-deployment.md` · **Status:** implemented

## 1. Summary
Cross-platform build, automated testing, version synchronization, code-signing, deployment, and public web presence for **Hello Party Quest (`com.levshitsvv.quest-hub`)**: automated 6-file version bumping (`bump-version.js`), signed iPadOS `.ipa` + `.xcarchive` generation and `devicectl` physical iPad Mini installation (`release-ipad.sh`), GitHub Actions macOS notarized release builds (`release.yml`), Vitest unit/component tests + Playwright E2E suite + UI ratchet gates, PlatformIO firmware builds, and the Cloudflare Pages static marketing/legal site (`pages/`).

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Version sync | `.agents/skills/release-ipad/scripts/bump-version.js` | Atomically updates SemVer across all 6 versioned manifests (`patch` / `minor` / `major` / explicit `X.Y.Z`) |
| iPad release pipeline | `.agents/skills/release-ipad/scripts/release-ipad.sh`, `.agents/skills/release-ipad/SKILL.md` | Runs `bump-version.js` → `xcodegen generate` → `npm run build` → `npx tauri ios build --ignore-version-mismatches` |
| Apple / Xcode config | `host-app/src-tauri/gen/apple/project.yml`, `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist`, `host-app/src-tauri/gen/apple/ExportOptions.plist` | `xcodegen` source of truth: iOS `17.0`, `DEVELOPMENT_TEAM: 655DSS539B`, `TARGETED_DEVICE_FAMILY: "2"` (iPad), Bluetooth usage strings, `UISceneAccessory` + `UIApplicationSceneManifest` |
| macOS CI/CD | `.github/workflows/release.yml`, `host-app/src-tauri/Info.plist`, `host-app/src-tauri/tauri.conf.json` | GitHub Actions on `macos-latest` (Node 20 + Rust stable): dry-run `tauri build --no-bundle` on `main`/PRs; signed & notarized release via `tauri-apps/tauri-action@v0` on `v*` tags |
| Frontend tests & E2E | `host-app/package.json`, `host-app/vite.config.ts`, `host-app/src/test/`, `host-app/playwright.config.ts`, `host-app/e2e/` | `npm test` (Vitest + RTL `22` files / `150` tests), `npm run test:e2e` (`@playwright/test@1.65.1`, Chromium `v1255`, `20` tests across `desktop` `1280×800` & `ipad` `1024×768`) |
| Firmware builds | `firmware-receiver/platformio.ini`, `firmware-button-box/platformio.ini` | `pio run` / `pio run -t upload` for `esp32dev` and `esp32-c3-devkitm-1` |
| Website | `pages/index.html`, `pages/architecture.html`, `pages/privacy.html`, `pages/support.html`, `pages/styles.css`, `pages/wrangler.toml`, `pages/README.md` | Static Cloudflare Pages project `hello-party-quest` (`https://hello-party-quest.pages.dev`) for App Store Connect landing, privacy policy, and support URLs |
| Validation scripts | `scripts/check-memory-bank.sh`, `scripts/check-ui-gates.sh`, `scripts/ui-gates-baseline.txt` | Validates memory bank paths/links + repository `.md` path hygiene, and enforces 12 UI ratchet gates (`G3_direct_storage=27`) |

## 3. Six Lockstep Versioned Configuration Files
Every version bump **must** keep these 6 files identical (currently `0.1.11`):
1. `host-app/package.json` → `"version"`
2. `host-app/package-lock.json` → root `"version"` and `packages[""].version`
3. `host-app/src-tauri/tauri.conf.json` → `"version"`
4. `host-app/src-tauri/Cargo.toml` → `[package] version`
5. `host-app/src-tauri/gen/apple/project.yml` → `CFBundleShortVersionString` & `CFBundleVersion`
6. `host-app/src-tauri/gen/apple/quest-hub_iOS/Info.plist` → `CFBundleShortVersionString` & `CFBundleVersion`

## 4. Key Flows
1. **Frontend Verification & E2E Battery**:
   - Install dependencies with `cd host-app && npm ci` (or `npm install`; peer dependencies resolve cleanly without `--legacy-peer-deps` or `--force`).
   - Run `npm run build`, `npm run lint`, `npm test` (`22` Vitest suites / `150` tests), `./scripts/check-ui-gates.sh`, and `npm run test:e2e` (auto-starts `npm run dev` on `http://localhost:1420` via `host-app/playwright.config.ts`, running `host-app/e2e/{shell-and-settings,teams-and-assignments,game-modes,projector-sync}.spec.ts` across `desktop` and `ipad` projects).
2. **Signed iPadOS Release & Physical Device Install**:
   - Pre-flight: `cd host-app && npm run build`, `cd host-app/src-tauri && cargo check`, `./scripts/check-memory-bank.sh`.
   - Execute `./.agents/skills/release-ipad/scripts/release-ipad.sh [patch|minor|major|X.Y.Z]`, producing `host-app/src-tauri/gen/apple/build/arm64/Hello Party Quest.ipa` and `host-app/src-tauri/gen/apple/build/quest-hub_iOS.xcarchive`.
   - Verify DerivedData bundle timestamp (`ls -ld`), then install & launch on Valentin's iPad Mini (`UDID: 3B22CF7A-6C0D-57FB-A276-E7E4995C6A87`) via `xcrun devicectl device install app` and `xcrun devicectl device process launch --device ... com.levshitsvv.quest-hub`.
3. **macOS Signed & Notarized GitHub Release**:
   - Pushing a git tag matching `v*` triggers `.github/workflows/release.yml` using Apple Developer secrets (`APPLE_CERTIFICATE`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`) to publish notarized macOS artifacts to GitHub Releases.
4. **Cloudflare Pages Deployment**:
   - From `pages/`, run `npx wrangler pages deploy . --project-name=hello-party-quest`.

## 5. Invariants & Business Rules
- Always run `xcodegen generate` inside `host-app/src-tauri/gen/apple/` after modifying `project.yml` or running `bump-version.js`; never hand-edit `quest-hub.xcodeproj/project.pbxproj`.
- Never run `npx tauri ios build` if `npm run build` (`tsc && vite build`, with `noUnusedLocals` / `noUnusedParameters` and `noUncheckedIndexedAccess` in `host-app/tsconfig.json`) fails; Xcode bundles `host-app/dist/` directly as a folder resource (`../../../dist` in `project.yml`).
- Update `docs/memory-bank/active-context.md` after bumping the project version.

## 6. Decisions & Gotchas
- **Decisions:** [ADR-001](../decisions.md#adr-001) · [ADR-010](../decisions.md#adr-010).
- **Gotchas:** [GOT-012](../gotchas.md#got-012) (`debug-iphoneos` from `tauri ios run` vs `release-iphoneos` from `tauri ios build`; hardcoded `~/.nvm/versions/node/v24.14.0/bin` prefix in `project.yml` pre-build `PATH`), ~~[GOT-027](../gotchas.md#got-027)~~ (resolved: `eslint` pinned to `^9.39.5` and unused `typescript-eslint` removed so plain `npm install` and `npm ci` succeed without `--legacy-peer-deps`).

## 7. Extension Points
- Add PlatformIO compile smoke checks (`pio run -d firmware-receiver` and `pio run -d firmware-button-box`), `npm run test:e2e`, and `./scripts/check-memory-bank.sh` as CI steps in `.github/workflows/release.yml`.

_Last curated: 2026-11-29 (Resolved GOT-027: plain npm install/npm ci without --legacy-peer-deps)_
