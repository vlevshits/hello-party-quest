# Memory Bank Curator Report Template

```markdown
## Memory Bank Update: <Mode A | Mode B | Mode C> — <Scope>

## Files Changed
| File | Change (`new` / `updated`) | Summary |
| :--- | :--- | :--- |

## Candidates for Shared Files (Parallel Bootstrap Shards Only)
- **Glossary rows:** `| **Term** | RU | Meaning | \`id\` | \`path\` |`
- **Decisions (`ADR` drafts):** ...
- **Gotchas (`GOT` drafts with `file:line`):** ...
- **Codebase-map / conventions notes:** ...

## Unverified or Dropped Memory Notes
- `<note>` — reason dropped

## Drift & Recommendations (For Other Owners)
- Doc-vs-code discrepancies (`spec-writer`), bugs (`*-developer`), or `TD-NNN` candidates

## Verification
- `./scripts/check-memory-bank.sh` → result
```

