# Quest Hub Agent Guidelines & Rules Index

This directory defines the structured visual rules, coding standards, localization requirements, documentation maintenance policies, and iOS deployment pipelines for the **Quest Hub (Hello Party Quest)** ecosystem.

---

## Modular Rule Documents

1. [UI & Design Guidelines](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/.agents/rules/ui-design-guidelines.md)
   - Dark mode base palette, frosted glass card aesthetics, and mode accent color tokens.
   - Corner radii rules (`rounded-2xl`, `rounded-xl`, `rounded-full`).
   - Typography hierarchy (`font-sans`, `font-mono`) and tactile button interaction states.
   - Bento grid rhythms and viewport stability (`min-h-[100dvh]`).

2. [Code Standards & Type Safety](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/.agents/rules/code-standards.md)
   - Mandatory localization (`t('key')`) and zero raw string literals in UI.
   - TypeScript `enum` enforcement (`src/types/enums.ts`) and zero magic strings in logic or props.

3. [iOS Build, Deployment & Native Best Practices](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/.agents/rules/ios-deployment.md)
   - DerivedData build target path verification (`debug-iphoneos` vs `release-iphoneos`).
   - Target device UDID and `devicectl` installation and process launch commands.
   - CoreBluetooth notification task abort patterns and multi-WKWebView `postMessage` synchronization.

---

## 📚 Technical Documentation Hub & Maintenance Rules

All project architecture, game mechanics, serial protocols, build instructions, configurations, and diagnostics are strictly documented in the `/docs` directory in both English and Russian:

| Chapter | English Document | Russian Document | Core Topic |
| :---: | :--- | :--- | :--- |
| **01** | [`docs/en/01_architecture.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/01_architecture.md) | [`docs/ru/01_architecture.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/01_architecture.md) | System design, hardware topologies, IPC, audio synthesis |
| **02** | [`docs/en/02_gameplay_mechanics.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/02_gameplay_mechanics.md) | [`docs/ru/02_gameplay_mechanics.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/02_gameplay_mechanics.md) | 11 game modes, FSM states, scoring algorithms, team models |
| **03** | [`docs/en/03_serial_protocol.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/03_serial_protocol.md) | [`docs/ru/03_serial_protocol.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/03_serial_protocol.md) | Serial/BLE ASCII protocol, ESP-NOW binary structs, opcodes |
| **04** | [`docs/en/04_setup_and_build.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/04_setup_and_build.md) | [`docs/ru/04_setup_and_build.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/04_setup_and_build.md) | Toolchain requirements, PlatformIO, Tauri v2, iOS deployment |
| **05** | [`docs/en/05_configuration.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/05_configuration.md) | [`docs/ru/05_configuration.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/05_configuration.md) | Game balance tables, roster presets, audio packs, hardware configs |
| **06** | [`docs/en/06_troubleshooting.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/en/06_troubleshooting.md) | [`docs/ru/06_troubleshooting.md`](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/docs/ru/06_troubleshooting.md) | Connectivity diagnostics, permissions, power & sleep debugging |

### ⚠️ Mandatory Documentation Policy for Agents:
1. **Always Consult Before Modifying**: Before changing game rules, serial command formats, hardware pinouts, or architecture, review the relevant `/docs` files.
2. **Synchronous Updates**: Whenever code changes affect game logic, communication protocols (Serial/BLE/ESP-NOW), hardware pinouts, team assignment models, or build scripts, agents **MUST immediately update the corresponding docs in BOTH English (`docs/en/`) and Russian (`docs/ru/`)**, as well as `README.md` and `README.ru.md`.
3. **1:1 Parity**: Maintain exact section layout, depth, Mermaid diagrams, and code snippets between the English and Russian document pairs.
4. **Code as Truth**: Never fabricate opcodes or configurations; all documentation entries must reflect source code constants and logic verbatim.

---

## Workspace Skills

1. [iPad Release Pipeline (`/release-ipad`)](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/.agents/skills/release-ipad/SKILL.md)
   - Automated version bumping across 6 config files.
   - `xcodegen` project regeneration, frontend TypeScript compilation, signed iOS release IPA build, and physical iPad Mini deployment via `devicectl`.
