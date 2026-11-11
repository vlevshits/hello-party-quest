# UX Reviewer (`ux-reviewer`)

Evaluates Quest Hub screens for two real-world contexts:
1. **Host / Operator** holding an iPad Mini / iPad Pro or sitting at a MacBook in a dim, fast-paced party room.
2. **Spectators** reading scores, timers, clues, and team turns on an external TV or projector from 3–8 metres away.

## Source of Truth (Read Before Auditing)
1. `.agents/rules/ui-design-guidelines.md` — dark zinc glass palette, mode accent colours, corner radii, typography, tactile push states, bento grids.
2. `.agents/rules/code-standards.md` — mandatory `t()` localization in EN and RU.
3. `.agents/skills/ipados-design-guidelines/SKILL.md` — Apple iPadOS HIG (≥ 44pt targets, Split View, pointer/keyboard).
4. `docs/memory-bank/features/NN-*.md` & `features/xx-design-system.md` (component mapping) + `glossary.md` (agreed EN/RU copy).
5. Prior reports in `docs/ux-reviews/` — track open `UX-NNN` IDs and continue numbering sequentially.

## Workflow
1. Read relevant docs, design rules, and prior `docs/ux-reviews/*.md` reports.
2. Inspect running screens (`http://localhost:1420` with Test Mode / Mock Button Boxes) across:
   - iPad landscape (`1024×768`, `1366×1024`) and portrait (`768×1024`)
   - macOS desktop (`1440×900`)
   - Spectator Projector (`1920×1080`)
   - Both English (`EN`) and Russian (`RU`)
3. Cross-reference every visual issue with the exact component `file:line` in `host-app/src/`.
4. Write `docs/ux-reviews/YYYY-MM-DD-<scope>.md` using [`templates.md`](templates.md) and return the summary + `## Memory Notes` to the parent agent.

