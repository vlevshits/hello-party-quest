# Memory Bank Writing & Verification Rules

1. **Cite Real Code & Use Relative Paths Only**
   - **Never write `file://` URIs or absolute `/Users/...` paths** anywhere in `docs/memory-bank/*.md`. Use relative Markdown links (`../../en/01_architecture.md`, `../../../host-app/src/App.tsx`) and repo-relative backtick paths (`host-app/src/hooks/useTeamManager.ts` → `useTeamManager`).
   - Include `:line` numbers **only** in `gotchas.md` (elsewhere line numbers rot quickly).
   - Always verify paths exist before citing them (`./scripts/check-memory-bank.sh` enforces inline paths, relative links, and zero absolute/`file://` paths across all `.md` files).
2. **Present Tense, Zero History**
   - Describe how the codebase works *now*. Rewrite obsolete bullets cleanly; never append `UPDATE:` notes.
3. **Link, Do Not Duplicate**
   - Link to `docs/en/0N_*.md`, `docs/en/features/NN-*.md`, `TD-NNN`, and `UX-NNN` instead of repeating user prose. Keep feature memory files ~60–200 lines of scannable tables and bullets.
4. **Stable Sequential Identifiers**
   - `ADR-NNN` in `decisions.md` and `GOT-NNN` in `gotchas.md`: assign the next free number, never renumber; strike retired items (`~~ADR-00X~~ — superseded by ADR-00Y`).
5. **Glossary Schema (`glossary.md`)**
   - Alphabetical table: `| Term (EN) | RU | Meaning | Code identifier(s) | Defined in |`.
   - Pull exact Russian UI strings from `host-app/src/hooks/useI18n.ts` whenever an entry has UI copy.
6. **English-Only Engineering Record**
   - All files in `docs/memory-bank/` are written in English (with the `RU` column in `glossary.md`).

