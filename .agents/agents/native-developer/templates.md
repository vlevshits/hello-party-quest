# Native Developer Report Template

```markdown
## Summary
- What was implemented and why:

## Native & IPC Surface Changes
- Files changed (`host-app/src-tauri/...`):
- Tauri commands / events / capabilities added or updated:
- Cross-tier impact (required `host-app/src/` or `firmware-*/` updates):

## Verification
- `cargo fmt --check` → result
- `cargo check` → result
- `cargo clippy --all-targets -- -D warnings` → result

## Open Questions, Risks & Tech Debt
- `TD-NNN` added (if any):

## Memory Notes
(format: `docs/memory-bank/README.md` §4, or `- none`)
```

