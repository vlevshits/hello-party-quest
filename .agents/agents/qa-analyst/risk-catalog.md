# Quest Hub Domain Risk Catalog

1. **Game State Machines (FSMs)**
   - Rapid double-presses from the same box, simultaneous presses across boxes, presses during `IDLE` or lockout windows.
   - False-start disqualification (Fastest Finger), elimination down to 1 or 0 active teams, Hot Potato bomb transitions, Simon sequence playback interruptions.
   - Mid-round reset, mode switching while timers/intervals are running, pause/resume timer drift.
2. **Team & Box Assignment Models**
   - Unassigned boxes pressing during a round; reassigning boxes mid-session; duplicate-team constraints; mismatch between connected box count and active team count across `DIRECT_EMULATION`, `DEDICATED_PER_TEAM`, `SHARED_TEAM_ROTATION`, and `SOLO_INDIVIDUAL`.
3. **Transport & Mock Emulation**
   - USB Serial / BLE disconnect mid-round, malformed or truncated ASCII lines, button boxes entering deep sleep, Test Mode mock-box parity with hardware events.
4. **Projector Synchronization**
   - Opening/closing projector mid-round; state parity between operator console and `ProjectorView` (scores, clues, blurred/tiled reveals, turn banners).
5. **Audio & Persistence**
   - iOS Safari/WKWebView first-gesture `AudioContext` unlock, custom sound playback from IndexedDB, corrupt or missing `localStorage` JSON recovery.
6. **Localization (EN / RU)**
   - Key parity in `host-app/src/hooks/useI18n.ts`, zero untranslated raw keys or hardcoded English strings, long Russian labels at iPad widths.

