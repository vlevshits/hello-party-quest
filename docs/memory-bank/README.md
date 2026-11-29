# Memory Bank

The memory bank is the project's **long-term, implementation-level memory** for
humans and AI agents. Agents start every conversation without memory of past
work; the memory bank is how they recover *what exists, where it lives, why it
is the way it is, and what to watch out for* — across firmware, the native
Tauri/Swift layer and the React host app — without re-reading ~25k lines of code.

> [!IMPORTANT]
> The memory bank describes **the code as it is now**. `docs/en/` + `docs/ru/`
> describe the product for users and builders; the memory bank describes how
> the code *actually* works. When they disagree, the code wins for the memory
> bank, and the discrepancy is recorded as a gotcha / tech-debt candidate.

## 1. How it relates to other docs

| Doc | Answers | Owner | Lifecycle |
| :--- | :--- | :--- | :--- |
| `docs/en/0N_*.md`, `docs/ru/0N_*.md` | Architecture, gameplay, protocol, build, config, troubleshooting (bilingual) | `spec-writer` | Changes with the product |
| `docs/en/features/`, `docs/ru/features/` | *What* each feature does: UX, rules, acceptance checklist (bilingual) | `spec-writer` | Changes with requirements |
| `docs/reviews/` | Architecture / code review reports | `architect-reviewer` | Append-only history |
| `docs/ux-reviews/` | UX findings (`UX-NNN`) | `ux-reviewer` | Append-only history |
| `docs/technical-debt.md` | Known shortcuts & tradeoffs (`TD-NNN`) | main agent / developers | Living register |
| **`docs/memory-bank/`** | *How / where / why* the code works today; shared vocabulary | **`memory-bank-curator`** | **Living, always current** |

The memory bank **links** to docs, reviews and TD items instead of copying them.
It is English-only (see `.agents/rules/memory-bank.md` §5).

## 2. Structure

| File | Purpose | Read when |
| :--- | :--- | :--- |
| [`README.md`](README.md) | This protocol and index | Always first |
| [`project-context.md`](project-context.md) | Product in one page: purpose, actors, hardware, stack, platforms | Starting any task |
| [`active-context.md`](active-context.md) | Current version, recent changes, in-flight work, next steps, open questions | Starting any task |
| [`architecture.md`](architecture.md) | System map: tiers, data flow of a button press, IPC, windows, persistence | Design / cross-cutting work |
| [`codebase-map.md`](codebase-map.md) | Directory/module → responsibility, hotspots (oversized files), where to put new code | Before touching unfamiliar code |
| [`conventions-and-patterns.md`](conventions-and-patterns.md) | Proven patterns with file references (mode module shape, enums, i18n, hooks, Tauri commands, firmware structs) | Before writing code |
| [`glossary.md`](glossary.md) | Domain + technical vocabulary (EN / RU / code identifier / where defined) | When a term is unclear; when naming things |
| [`decisions.md`](decisions.md) | Architecture Decision Log (`ADR-NNN`) | Before changing an established approach |
| [`gotchas.md`](gotchas.md) | Pitfalls, past bugs, non-obvious invariants (`GOT-NNN`) | Before coding / debugging |
| [`features/`](features/) | One file per feature: code map, flows, invariants, decisions, gotchas | Before working on that feature |

Feature files share numbers with `docs/en/features/NN-<slug>.md`. Game mode
with enum index N lives in feature 20+N. Cross-cutting areas without a user
feature use `features/xx-<name>.md`.

## 3. Read protocol (all agents)

1. Read `README.md`, `active-context.md` and the relevant `features/NN-*.md`.
2. Read `conventions-and-patterns.md` and `gotchas.md` before writing code.
3. Use `glossary.md` terms and identifiers when naming things and writing docs,
   tests, reports and UI copy.
4. Read `decisions.md` before proposing to change an established approach.
5. Treat the memory bank as a **map, not the territory**: verify cited code.
   Report stale entries under *Memory Notes* (§4).

## 4. Write protocol

- **Single writer:** only `memory-bank-curator` edits `docs/memory-bank/`.
- **Every other agent contributes** by ending its final report with:

  ```
  ## Memory Notes
  - New/changed terms: <term> — <meaning> (<code identifier>, <file>)
  - Decisions: <decision> — <why> (<alternatives rejected>)
  - Gotchas: <pitfall / root cause / invariant> (<file:line>)
  - Code map changes: <new modules, hooks, components, commands, opcodes, enums, i18n keys>
  - Stale memory: <memory-bank file/section> — <what is wrong>
  ```

  Write `- none` when there is nothing to add.
- **When the curator runs:** Close step of every feature, after significant
  fixes/refactors/protocol changes, and on request (*Audit*).

## 5. Writing rules (curator)

- **Evidence-based:** cite repo-relative paths (`host-app/src/modes/config.ts`)
  and symbols. Line numbers only in `gotchas.md`.
- **Concise and scannable:** tables and bullets; no narrative history.
- **Current, not historical:** rewrite outdated statements; history is in git.
- **Link, don't duplicate:** `docs/en/…`, `TD-NNN`, `UX-NNN`, review reports.
- **Stable IDs:** `ADR-NNN`, `GOT-NNN`; never renumber; strike retired entries.
- **Glossary** alphabetical, one row per term.
- Each file ends with `_Last curated: YYYY-MM-DD (<reason>)_`.
- Run `scripts/check-memory-bank.sh` after editing.

## 6. Feature file template (`features/NN-<slug>.md`)

```markdown
# <Feature name> — Implementation Memory

**Docs:** [EN](../../en/features/NN-<slug>.md) · [RU](../../ru/features/NN-<slug>.md) ·
**Chapters:** … · **Status:** implemented | partial | not started

## 1. Summary
2–5 sentences: what is implemented today; notable deviations from docs.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| Firmware | firmware-*/src/main.cpp | structs, handlers |
| Native (Rust/Swift) | host-app/src-tauri/src/…, gen/apple/Sources/… | commands, events |
| Mode logic | host-app/src/modes/<mode>/index.ts | state, reducers, scoring |
| Hooks / services | host-app/src/hooks/…, services/… | |
| Components | host-app/src/components/… | admin-controls, presenter-view |
| Enums / types | host-app/src/types/enums.ts, modes/types.ts | |
| i18n | `<prefix>.*` keys in hooks/useI18n.ts | |
| Persistence | localStorage / IndexedDB keys, NVS keys | |
| Tests | … | (none yet if absent) |

## 3. Key Flows
Numbered steps for the 1–3 most important flows (press → hub → host → mode → UI/projector/sound/LED).

## 4. Invariants & Business Rules
## 5. Decisions        (link decisions.md#adr-nnn for cross-cutting ones)
## 6. Gotchas & Known Limitations   (link GOT-NNN, TD-NNN, UX-NNN)
## 7. Extension Points

_Last curated: YYYY-MM-DD (<reason>)_
```

## 7. Feature index

| # | Feature | Memory file |
| :--- | :--- | :--- |
| 00 | Internationalization (EN/RU) | [features/00-internationalization.md](features/00-internationalization.md) |
| 01 | Serial & BLE transport | [features/01-serial-ble-transport.md](features/01-serial-ble-transport.md) |
| 02 | Receiver hub firmware | [features/02-receiver-hub-firmware.md](features/02-receiver-hub-firmware.md) |
| 03 | Button box firmware | [features/03-button-box-firmware.md](features/03-button-box-firmware.md) |
| 04 | Device registry & test mode | [features/04-device-registry-and-test-mode.md](features/04-device-registry-and-test-mode.md) |
| 05 | Team management | [features/05-team-management.md](features/05-team-management.md) |
| 06 | Game mode framework | [features/06-game-mode-framework.md](features/06-game-mode-framework.md) |
| 07 | Projector display | [features/07-projector-display.md](features/07-projector-display.md) |
| 08 | Sound engine | [features/08-sound-engine.md](features/08-sound-engine.md) |
| 09 | Macro emulation & accessibility | [features/09-macro-emulation-accessibility.md](features/09-macro-emulation-accessibility.md) |
| 10 | Settings & persistence | [features/10-settings-and-persistence.md](features/10-settings-and-persistence.md) |
| 11 | App shell & navigation | [features/11-app-shell-and-navigation.md](features/11-app-shell-and-navigation.md) |
| 20 | Mode 0 — Direct Emulation | [features/20-mode-direct-emulation.md](features/20-mode-direct-emulation.md) |
| 21 | Mode 1 — Buzzer Duel | [features/21-mode-buzzer-duel.md](features/21-mode-buzzer-duel.md) |
| 22 | Mode 2 — All-Press Challenge | [features/22-mode-all-press.md](features/22-mode-all-press.md) |
| 23 | Mode 3 — Color Match | [features/23-mode-color-match.md](features/23-mode-color-match.md) |
| 24 | Mode 4 — Simon Says | [features/24-mode-simon-says.md](features/24-mode-simon-says.md) |
| 25 | Mode 5 — Hot Potato | [features/25-mode-hot-potato.md](features/25-mode-hot-potato.md) |
| 26 | Mode 6 — Fastest Finger | [features/26-mode-fastest-finger.md](features/26-mode-fastest-finger.md) |
| 27 | Mode 7 — Whack-a-Mole | [features/27-mode-whack-a-mole.md](features/27-mode-whack-a-mole.md) |
| 28 | Mode 8 — Elimination | [features/28-mode-elimination.md](features/28-mode-elimination.md) |
| 29 | Mode 9 — Guess the Movie | [features/29-mode-guess-the-movie.md](features/29-mode-guess-the-movie.md) |
| 30 | Mode 10 — Guess the Picture | [features/30-mode-guess-the-picture.md](features/30-mode-guess-the-picture.md) |
| 31 | Mode 11 — Quiz | [features/31-mode-quiz.md](features/31-mode-quiz.md) |
| xx | Design system (shadcn/ui, tokens) | [features/xx-design-system.md](features/xx-design-system.md) |
| xx | Build, release & website | [features/xx-build-and-release.md](features/xx-build-and-release.md) |

_Last curated: 2026-11-29 (Added feature 31: Mode 11 Quiz)_

