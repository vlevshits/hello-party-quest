---
trigger: always_on
---

# Documentation Workflow & Markdown Path Rules

## 1. Strictly Relative Paths in All Markdown (`.md`) Files
- **NEVER write absolute paths or `file://` URIs in any `.md` file** (`docs/**`, `README*.md`, `.agents/**`, `pages/**`, review reports, memory bank, skills, or rules).
  - Forbidden in `.md` files: `file:///...`, `/Users/...`, `/home/...`, `C:\...`, or repo-root leading slashes (`/docs/en/...`).
  - Required for Markdown links: **relative paths from the current `.md` file** (e.g. `[01_architecture.md](../01_architecture.md)`, `[serial.rs](../../host-app/src-tauri/src/serial.rs)`).
  - Required for inline code file citations: **repo-relative paths** without a leading slash (e.g. `` `host-app/src/App.tsx` ``) or `$HOME` / `~` for user-home tool caches (e.g. `~/Library/Developer/Xcode/DerivedData/...`).
- `./scripts/check-memory-bank.sh` enforces zero `file://` and zero `/Users/` occurrences across all repository `.md` files.

## 2. English-First During Development, Russian Translation Only at Close
To avoid redundant translation churn while requirements, designs, and implementations evolve:
- **During active development (*Specify → Design → Implement → Review → Verify → UX Review*):**
  - Read and update **only** English docs (`docs/en/01..06_*.md`, `docs/en/features/NN-*.md`, and `README.md`).
  - **Do NOT create or edit `docs/ru/` or `README.ru.md` mid-task.**
  - Engineering records (`docs/memory-bank/`, `docs/reviews/`, `docs/ux-reviews/`, `docs/technical-debt.md`) remain English-only permanently (only `docs/memory-bank/glossary.md` carries a `RU` UI-term column).
  - *(App UI strings in `host-app/src/hooks/useI18n.ts` are source code, not docs — still add keys to both `en` and `ru` dictionaries so builds pass.)*
- **At Feature / Milestone Close (Translation Pass):**
  - Once code, review, QA, and UX fixes are complete and `docs/en/` + `README.md` reflect final code truth, invoke `spec-writer` (Mode 2 — Translate) to create/update `docs/ru/` and `README.ru.md` with strict 1:1 structural parity.
