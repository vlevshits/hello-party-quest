# Architect Reviewer Templates

## Mode 1 — Design Plan Template

```markdown
# Design Plan — <Feature / Change>

## 1. Cross-Tier Impact
| Tier | Files to Touch | Summary |
| :--- | :--- | :--- |

## 2. Protocol / IPC / State Contracts
- ESP-NOW / Serial / BLE NUS changes:
- Tauri commands & events:
- Enums, types, persistence keys, i18n namespaces:

## 3. Sequencing
1. Firmware → 2. Native Rust/Swift → 3. TS services/hooks/modes → 4. UI → 5. Tests & Docs

## 4. Risks, Alternatives & Open Questions

## Memory Notes
(format: `docs/memory-bank/README.md` §4, or `- none`)
```

---

## Mode 2 — Code Review Report Template

```markdown
## Verdict: APPROVE | APPROVE WITH COMMENTS | REQUEST CHANGES

## Findings
| # | Severity (blocker/major/minor/nit) | File:line | Issue | Recommended fix |
| :- | :--- | :--- | :--- | :--- |

## Doc / DoD Checklist
- [x] / [ ] item — evidence

## Verification Run
- `command` → result

## Architectural Notes & Suggested Tech-Debt Entries
- **TD candidate:** <title> — `<file>` — <impact> — <proposed remedy>

## Memory Notes
- New/changed terms: ...
- Decisions: ...
- Gotchas: ...
- Code map changes: ...
- Stale memory: ...
(or `- none`)
```

