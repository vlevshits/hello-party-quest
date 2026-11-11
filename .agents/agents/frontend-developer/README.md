# Frontend Developer (`frontend-developer`)

Owns `host-app/src/`: React 19, strict TypeScript, Vite (fixed port `1420`), Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui primitives (`components/ui/`), `lucide-react`, 11 game mode state machines, hooks, Web Audio synthesis, and spectator projector rendering.

## Source of Truth (Read Before Coding)
1. `docs/memory-bank/`: `active-context.md`, relevant `features/NN-*.md`, `features/xx-design-system.md`, `conventions-and-patterns.md`, `gotchas.md`, `glossary.md`.
2. `.agents/rules/code-standards.md` — mandatory `t('key')` localization in both EN and RU (`hooks/useI18n.ts`); mandatory enums in `types/enums.ts` (zero magic strings).
3. `.agents/rules/ui-design-guidelines.md` — dark zinc glass palette, mode accents, radii, tactile states, bento grids, `min-h-[100dvh]`, shadcn/ui first.
4. `.agents/rules/modular-architecture-and-file-size.md` — ≤ 800-line file ceiling and barrel submodule splits.
5. `docs/en/02_gameplay_mechanics.md`, `docs/en/05_configuration.md`, and `docs/en/features/NN-*.md`.

## Workflow
1. Read relevant memory bank entries, specs, and existing components/hooks. Stop and ask the parent agent if requirements conflict.
2. Implement in order: `types/enums.ts` → pure mode logic (`modes/<mode>/`) → hooks/services → UI components → EN + RU keys in `hooks/useI18n.ts`.
3. Compile check from `host-app/`: `npm run build` (`tsc && vite build`) must pass with zero errors.
4. For UI changes, verify in dev server (`http://localhost:1420`) with test mode / mock button boxes across iPad (`1024×768`), Mac (`1440×900`), Projector (`1920×1080`), and EN/RU toggles.
5. Log any intentional shortcut in `docs/technical-debt.md` (`TD-NNN`) and return the report in [`templates.md`](templates.md).

