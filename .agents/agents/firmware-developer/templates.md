# Firmware Developer Report Template

```markdown
## Summary
- Firmware changes and target tier (`firmware-receiver` / `firmware-button-box`):

## On-Wire Protocol & Pinout Impact
- Packed struct / opcode / ASCII serial changes (before → after):
- Required `host-app/src-tauri/` or `host-app/src/` updates:

## Verification
- `pio run` (`firmware-receiver/`) → result
- `pio run` (`firmware-button-box/`) → result
- Physical hardware checks still needed:

## Open Questions, Risks & Tech Debt
- `TD-NNN` added (if any):

## Memory Notes
(format: `docs/memory-bank/README.md` §4, or `- none`)
```

