# Quest Hub Agent Guidelines & Rules Index

This directory defines the structured visual rules, coding standards, localization requirements, documentation maintenance policies, subagent roles, and iOS deployment pipelines for the **Quest Hub (Hello Party Quest)** ecosystem.

---

## 🧠 Start Here: the Memory Bank

`docs/memory-bank/` is the project's long-term implementation memory (English, agent-facing). Agents have no memory between sessions — read it before acting:

1. [`docs/memory-bank/README.md`](../docs/memory-bank/README.md) — protocol, template & feature index.
2. `active-context.md` → `glossary.md` → relevant `features/NN-*.md` → `conventions-and-patterns.md`, `gotchas.md`, `decisions.md`.

Protocol ([`rules/memory-bank.md`](rules/memory-bank.md)): **recall** before acting → every subagent report ends with **`## Memory Notes`** → only **`memory-bank-curator`** writes the memory bank. Integrity & relative-path check: `scripts/check-memory-bank.sh`.

---

## 🤖 Subagent Roles (`.agents/agents/`)

Each subagent has a compact auto-discovered entrypoint (`agents/<name>.md`) paired with its own dedicated reference subfolder (`agents/<name>/`). Delegation table and the standard workflow (*Recall → Specify → Design → Implement → Review → Verify → UX Review → Close & Translate → Remember*) live in [`rules/subagent-delegation.md`](rules/subagent-delegation.md).

| Agent | Subfolder Docs | Owns |
| :--- | :--- | :--- |
| [`spec-writer`](agents/spec-writer.md) | [`agents/spec-writer/`](agents/spec-writer/README.md) | `docs/en` & `README.md` during dev; `docs/ru` & `README.ru.md` translation at Close |
| [`frontend-developer`](agents/frontend-developer.md) | [`agents/frontend-developer/`](agents/frontend-developer/README.md) | React/TS host app UI, game modes, hooks, i18n, sound |
| [`native-developer`](agents/native-developer.md) | [`agents/native-developer/`](agents/native-developer/README.md) | Tauri Rust (serial, BLE, macros), Swift/iOS sources |
| [`firmware-developer`](agents/firmware-developer.md) | [`agents/firmware-developer/`](agents/firmware-developer/README.md) | ESP32 receiver hub & ESP32-C3 button box firmware |
| [`architect-reviewer`](agents/architect-reviewer.md) | [`agents/architect-reviewer/`](agents/architect-reviewer/README.md) | Design plans, code review → `docs/reviews/` |
| [`qa-analyst`](agents/qa-analyst.md) | [`agents/qa-analyst/`](agents/qa-analyst/README.md) | Build battery, tests, acceptance verification (mock boxes) |
| [`ux-reviewer`](agents/ux-reviewer.md) | [`agents/ux-reviewer/`](agents/ux-reviewer/README.md) | iPad/Mac/projector UX audits → `docs/ux-reviews/` |
| [`memory-bank-curator`](agents/memory-bank-curator.md) | [`agents/memory-bank-curator/`](agents/memory-bank-curator/README.md) | `docs/memory-bank/` (single writer) |

---

## Modular Rule Documents

1. [UI & Design Guidelines](rules/ui-design-guidelines.md)
   - Dark mode base palette, frosted glass card aesthetics, and mode accent color tokens.
   - Corner radii rules (`rounded-2xl`, `rounded-xl`, `rounded-full`).
   - Typography hierarchy (`font-sans`, `font-mono`) and tactile button interaction states.
   - Bento grid rhythms and viewport stability (`min-h-[100dvh]`).

2. [Code Standards & Type Safety](rules/code-standards.md)
   - Mandatory localization (`t('key')`) and zero raw string literals in UI.
   - TypeScript `enum` enforcement (`src/types/enums.ts`) and zero magic strings in logic or props.

3. [iOS Build, Deployment & Native Best Practices](rules/ios-deployment.md)
   - DerivedData build target path verification (`debug-iphoneos` vs `release-iphoneos`).
   - Target device UDID and `devicectl` installation and process launch commands.
   - CoreBluetooth notification task abort patterns and multi-WKWebView `postMessage` synchronization.

4. [iPadOS Human Interface Guidelines](rules/ipados-hig.md) *(glob-scoped to UI & Swift)*
   - ≥ 44×44 pt touch targets, Split View / Stage Manager responsiveness, sidebar/top-toolbar navigation, pointer/keyboard safety, and external AirPlay/HDMI spectator display rules.

5. [Memory Bank Protocol](rules/memory-bank.md) *(always on)*
   - Recall → Memory Notes → single-writer curator; English-only engineering records exempt from EN/RU parity.

6. [Subagent Delegation](rules/subagent-delegation.md) *(always on)*
   - Role table and standard feature workflow.

7. [Modular Architecture & File Size](rules/modular-architecture-and-file-size.md)
   - 800-line ceiling, barrel/`mod.rs`/firmware split patterns, mode logic ↔ UI layering.

8. [Documentation Workflow & Markdown Path Rules](rules/documentation-language-workflow.md) *(always on)*
   - Strictly relative paths in all `.md` files (never `file://` or absolute `/Users/...` paths); English-only docs during dev and Russian translation only at Close.

9. [UI Component Gates](rules/ui-component-gates.md) *(glob-scoped to `host-app/src/**/*.ts(x)`)*
   - Definition of Done for UI: 12 automated ratchet gates (`./scripts/check-ui-gates.sh`, baseline in `scripts/ui-gates-baseline.txt`) + review checklist (reuse, props budget, hooks, contexts, enums/i18n, resilience, a11y/iPad, tests) and per-role enforcement workflow.

---

## 📚 Technical Documentation Hub & Maintenance Rules

All project architecture, game mechanics, serial protocols, build instructions, configurations, and diagnostics are documented in `/docs`:

| Chapter | English Document | Russian Document (Translated at Close) | Core Topic |
| :---: | :--- | :--- | :--- |
| **01** | [`docs/en/01_architecture.md`](../docs/en/01_architecture.md) | [`docs/ru/01_architecture.md`](../docs/ru/01_architecture.md) | System design, hardware topologies, IPC, audio synthesis |
| **02** | [`docs/en/02_gameplay_mechanics.md`](../docs/en/02_gameplay_mechanics.md) | [`docs/ru/02_gameplay_mechanics.md`](../docs/ru/02_gameplay_mechanics.md) | 11 game modes, FSM states, scoring algorithms, team models |
| **03** | [`docs/en/03_serial_protocol.md`](../docs/en/03_serial_protocol.md) | [`docs/ru/03_serial_protocol.md`](../docs/ru/03_serial_protocol.md) | Serial/BLE ASCII protocol, ESP-NOW binary structs, opcodes |
| **04** | [`docs/en/04_setup_and_build.md`](../docs/en/04_setup_and_build.md) | [`docs/ru/04_setup_and_build.md`](../docs/ru/04_setup_and_build.md) | Toolchain requirements, PlatformIO, Tauri v2, iOS deployment |
| **05** | [`docs/en/05_configuration.md`](../docs/en/05_configuration.md) | [`docs/ru/05_configuration.md`](../docs/ru/05_configuration.md) | Game balance tables, roster presets, audio packs, hardware configs |
| **06** | [`docs/en/06_troubleshooting.md`](../docs/en/06_troubleshooting.md) | [`docs/ru/06_troubleshooting.md`](../docs/ru/06_troubleshooting.md) | Connectivity diagnostics, permissions, power & sleep debugging |
| **Features** | [`docs/en/features/README.md`](../docs/en/features/README.md) | [`docs/ru/features/README.md`](../docs/ru/features/README.md) | Per-feature specifications (`00`–`11` platform, `20`–`30` game modes) |

### ⚠️ Mandatory Documentation Policy for Agents:
1. **Always Consult English Docs Before Modifying**: During planning, coding, reviewing, and testing, consult `docs/en/` (never `docs/ru/`).
2. **English-First During Development, Russian Translation at Close**: Write and update **only** `docs/en/` and `README.md` during development; translate into `docs/ru/` and `README.ru.md` only at the final Close step (see [`rules/documentation-language-workflow.md`](rules/documentation-language-workflow.md)).
3. **1:1 Parity at Close**: Maintain exact section layout, depth, Mermaid diagrams, and code snippets between the English and Russian document pairs.
4. **Code as Truth**: Never fabricate opcodes or configurations; all documentation entries must reflect source code constants and logic verbatim.
5. **Relative Paths Only**: Never use `file://` URIs or absolute filesystem paths in any `.md` file — always use relative Markdown links and repo-relative inline code paths.

---

## Workspace Skills (`.agents/skills/`)

1. [iPad Release Pipeline (`/release-ipad`)](skills/release-ipad/SKILL.md)
   - Automated version bumping across 6 config files, `xcodegen` regeneration, frontend TypeScript compilation, signed iOS release IPA build, and physical iPad Mini deployment via `devicectl`.
2. [iPadOS Design Guidelines](skills/ipados-design-guidelines/SKILL.md)
   - Full Apple HIG reference for iPad adaptive layouts, multitasking, pointer/trackpad magnetism, keyboard shortcuts, and VoiceOver accessibility.
