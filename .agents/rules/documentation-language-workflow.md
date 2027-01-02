# Documentation Workflow & Markdown Path Rules

## 1. Strictly Relative Paths in All Markdown (`.md`) Files
- **NEVER write absolute paths or `file://` URIs in any `.md` file** (`docs/**`, `README.md`, `.agents/**`, review reports, memory bank, or rules).
  - Forbidden in `.md` files: `file:///...`, `/Users/...`, `/home/...`, `C:\...`, or repo-root leading slashes (`/docs/en/...`).
  - Required for Markdown links: **relative paths from the current `.md` file** (e.g. `[01_architecture.md](../01_architecture.md)`, `[quest_wire.h](../../firmware/libs/quest_link/src/quest_wire.h)`).
  - Required for inline code file citations: **repo-relative paths** without a leading slash (e.g. `` `driver-app/Cargo.toml` ``) or `$HOME` / `~` for user-home tool caches.
- `./scripts/check-memory-bank.sh` enforces zero `file://` and zero `/Users/` occurrences across all repository `.md` files.

## 2. English-Only Documentation
- All repository documentation (`docs/en/`, `README.md`, `docs/memory-bank/`, `docs/reviews/`, `docs/technical-debt.md`) is maintained in **English only**.
- **Code as Truth:** Never fabricate opcodes or configurations; all documentation entries must reflect source code constants and logic verbatim.
