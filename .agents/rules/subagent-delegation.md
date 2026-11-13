---
trigger: always_on
---

# Role-Based Subagent Delegation

This workspace defines custom subagents in `.agents/agents/`. When a piece of
work matches a role, delegate it to that subagent instead of doing it inline.

| Work type | Subagent |
| :--- | :--- |
| New/changed requirements, English feature specs (`docs/en/features/`), chapter updates in `docs/en/`, `README.md` during dev; final Russian translation (`docs/ru/`, `README.ru.md`) at Close | `spec-writer` |
| React 19 / TypeScript UI in `host-app/src/`: game modes (`modes/`), hooks, components, shadcn/ui primitives, Tailwind v4, i18n (`useI18n.ts`), enums, sound engine, projector view | `frontend-developer` |
| Tauri v2 Rust backend (`host-app/src-tauri/src/`: serial, BLE/btleplug, enigo macros, commands), Swift/ObjC iOS sources (`gen/apple/Sources/`), capabilities, `tauri.conf.json`, Xcode/xcodegen | `native-developer` |
| ESP32 firmware (`firmware-receiver/`, `firmware-button-box/`): ESP-NOW, BLE NUS, serial protocol, NVS, LEDs, deep sleep, PlatformIO | `firmware-developer` |
| Feature design/planning, architecture decisions, code review, protocol consistency across tiers, security/robustness review | `architect-reviewer` |
| Test plans, build verification (`npm run build`, `cargo check/clippy`, `pio run`), Playwright E2E with mock button boxes, DoD verification, bug reproduction, regression checks | `qa-analyst` |
| UI/UX review on iPad / Mac / projector screens: accessibility, touch targets, alignment, hierarchy, consistency with `.agents/rules/ui-design-guidelines.md` | `ux-reviewer` |
| Memory bank & glossary upkeep: per-feature implementation memory, glossary, architecture/codebase maps, decision log, gotchas, active context; staleness audits | `memory-bank-curator` |

## Standard Feature Workflow

R. **Recall** — main agent reads `docs/memory-bank/active-context.md`, the
   relevant `features/NN-*.md`, `glossary.md` and `gotchas.md`, and builds the
   *context pack* every subagent prompt carries.
0. **Specify (English only)** — for a new/changed requirement, `spec-writer`
   updates **only** `docs/en/features/NN-*.md` (and `docs/en/01..06_*.md` /
   `README.md` if affected). Do **not** touch `docs/ru/` yet. Resolve *Open
   Questions* with the user. Skip when English docs already cover the work.
1. **Design** — `architect-reviewer` (Mode 1) produces the technical plan from
   `docs/en/`; cross-tier changes (opcode, packet struct, IPC event) must list
   every tier touched: firmware ↔ Rust ↔ TS.
2. **Implement** — `firmware-developer` / `native-developer` first when the
   protocol or native surface changes, then `frontend-developer`. Independent
   work may run in parallel.
3. **Review** — `architect-reviewer` (Mode 2). Blocker/major findings go back to
   the owning developer, then re-review.
   For any `host-app/src/` change the developer and reviewer apply
   [`ui-component-gates.md`](ui-component-gates.md) (`./scripts/check-ui-gates.sh`
   must pass; baseline may only decrease).
4. **Verify** — `qa-analyst` runs the build battery (including
   `./scripts/check-ui-gates.sh`), checks DoD traceability
   against `docs/en/` and exercises UI flows in the browser using mock button
   boxes (test mode).
5. **UX Review** — mandatory when `host-app/src/` UI changed. `ux-reviewer`
   writes `docs/ux-reviews/YYYY-MM-DD-<scope>.md` with `UX-NNN` tasks;
   critical/major go to `frontend-developer`; minor ones may become `TD-NNN`.
6. **Close & Translate** — update `docs/technical-debt.md`; `spec-writer`
   finalizes `docs/en/` + `README.md` to match shipped code and **only now**
   creates/updates the Russian translations in `docs/ru/` + `README.ru.md` with
   1:1 parity (per `.agents/rules/documentation-language-workflow.md`).
7. **Remember** — mandatory: `memory-bank-curator` (Mode A) with the change set
   and **all `## Memory Notes`** collected; it runs `scripts/check-memory-bank.sh`.

Outside the full workflow (bug fixes, refactors, firmware tweaks), still invoke
`memory-bank-curator` (Mode A, small scope) when the change alters what the
memory bank says.

## Delegation Guidelines
- Subagents do not see this conversation: include the goal, relevant doc paths,
  acceptance criteria and prior findings in the prompt, plus the context pack.
- Keep every `## Memory Notes` section and pass them to the curator.
- Trivial edits (typo, one string) may be done directly.
- Summarize each subagent's report to the user rather than pasting it.

