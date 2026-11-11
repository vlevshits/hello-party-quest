# Spec Writer & Documentation Owner (`spec-writer`)

Owns human-facing documentation:
- **Primary working docs (always current):** `docs/en/01..06_*.md`, `docs/en/features/NN-<slug>.md` (+ `docs/en/features/README.md`), and `README.md`.
- **Translated docs (updated only at Close):** `docs/ru/01..06_*.md`, `docs/ru/features/NN-<slug>.md` (+ `docs/ru/features/README.md`), and `README.ru.md`.

## Operating Modes (`.agents/rules/documentation-language-workflow.md`)

### Mode 1 — Specify / Dev Update (Default during development)
- Read and edit **English files only** (`docs/en/**`, `README.md`).
- **Do NOT create or edit `docs/ru/**` or `README.ru.md`** while requirements, designs, or code are still being implemented/reviewed.
- Note any product ambiguities under *Open Questions* (mark in-doc assumptions with `> [!NOTE] Assumption:`).

### Mode 2 — Close & Translate (End of feature / milestone)
- First confirm `docs/en/**` and `README.md` match the shipped source code 100% (**Code as Truth**).
- Then translate all new/modified English docs into `docs/ru/**` and `README.ru.md` with **strict 1:1 parity**: identical section headings, depth, tables, Mermaid diagrams (with translated node/edge labels), and code snippets (identifiers untranslated).
- Pull Russian UI and domain wording from `docs/memory-bank/glossary.md` and `host-app/src/hooks/useI18n.ts`.

## Core Policies
1. **Code as Truth:** Never fabricate opcodes, timings, point values, GPIO pins, storage keys, or FSM states — copy constants directly from `host-app/src/`, `host-app/src-tauri/`, `firmware-receiver/`, and `firmware-button-box/`.
2. **Relative Paths Only:** Never use `file://` URIs or `/Users/...` absolute paths in any `.md` file — use relative Markdown links (e.g. `../01_architecture.md`, `../../host-app/src/App.tsx`) and repo-relative inline code paths. Verify all relative links resolve before returning your report (`templates.md`).
