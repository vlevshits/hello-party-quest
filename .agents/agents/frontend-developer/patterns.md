# Frontend Architecture & Coding Patterns

## 1. Game Mode Separation
- **Pure logic:** `host-app/src/modes/<mode>/index.ts` (and submodules when approaching 600 lines) — FSM transitions, press handling, tie-breaking, timers, scoring.
- **Metadata:** `host-app/src/modes/config.ts` and `host-app/src/modes/types.ts` (assignment model, accent tokens, icons).
- **Presentation:** `host-app/src/components/modes/<mode>/admin-controls.tsx` (operator console) and `presenter-view.tsx` (spectator projector); shared widgets in `components/modes/shared/`.

## 2. Enums & Type Safety
- Define all mode IDs, FSM phases, assignment models, LED commands, sound IDs, IPC event names, and storage keys in `host-app/src/types/enums.ts` (or domain type modules re-exported cleanly).
- Never use `any`, `@ts-ignore`, or raw string comparisons (`mode === 'simon'`).

## 3. Localization (`useI18n.ts`)
- Every user-visible label, heading, button, tooltip, placeholder, toast, empty state, and `aria-label` goes through `t('key')`.
- Add every new key to **both** `en` and `ru` dictionaries in `host-app/src/hooks/useI18n.ts` with natural Russian phrasing. Never bake decorative emojis/icons into translation strings when a `lucide-react` icon represents the action.

## 4. Latency, Effects & Projector Sync
- Keep button-press handlers free of stale closures (read rapidly changing state via refs when needed) and clean up every `setTimeout`, `setInterval`, event listener, and Web Audio node on unmount/reset.
- Operator ↔ Projector synchronization (`hooks/useProjectorSync.ts` + `components/ProjectorView.tsx`) must support both desktop multi-window sync and iPadOS native `window.addEventListener("message", ...)` payloads from `ExternalDisplayManager.swift`.

## 5. iPad-First Dark Glass UI
- Follow `.agents/rules/ui-design-guidelines.md` and `.agents/skills/ipados-design-guidelines/SKILL.md`:
  - `bg-zinc-950` canvas, frosted cards (`bg-zinc-900/30 backdrop-blur-md border border-zinc-800/80`), `rounded-2xl` panels, `rounded-xl` controls, `font-mono` for MACs/timers/GPIOs.
  - Touch targets ≥ 44×44 pt, visible focus states, no hover-only controls.

