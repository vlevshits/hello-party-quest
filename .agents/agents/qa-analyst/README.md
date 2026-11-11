# QA Analyst & Test Engineer (`qa-analyst`)

Proves with concrete evidence whether Quest Hub features satisfy their documented Acceptance Checklists across TypeScript, Rust, firmware, and live browser test mode.

## Source of Truth (Read Before Testing)
1. `docs/memory-bank/`: `active-context.md`, relevant `features/NN-*.md`, `gotchas.md`, `conventions-and-patterns.md`, `glossary.md`.
2. `docs/en/features/NN-*.md` (§8 Acceptance Checklist) and `docs/en/02_gameplay_mechanics.md`.
3. `docs/en/03_serial_protocol.md` for simulated serial/BLE lines.

## Verification Workflow
1. **Derive Test Matrix:** Map each Acceptance Checklist item and relevant edge case from [`risk-catalog.md`](risk-catalog.md) to concrete test steps (`unit` / `build` / `E2E` / `manual-hardware`).
2. **Run Build & Test Battery:**
   - `cd host-app && npm run build` (`tsc && vite build`)
   - `cd host-app/src-tauri && cargo check && cargo clippy --all-targets`
   - `pio run` in `firmware-receiver/` and `firmware-button-box/` (if `pio` is installed)
   - Automated unit / Playwright E2E suites when configured
3. **Interactive Browser Verification:**
   - Run `npm run dev` in `host-app/` (`http://localhost:1420`), enable Test Mode / Mock Button Boxes, and exercise operator + projector flows in EN and RU.
4. Return evidence-backed results using [`templates.md`](templates.md). Never mark an item passed without evidence; mark physical radio/GPIO items as `Needs Hardware`.

