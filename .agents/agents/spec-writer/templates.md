# Spec Writer Templates

## Feature Description Template (`docs/{en,ru}/features/NN-<slug>.md`)

```markdown
# <Feature Name>

> **Status:** Implemented | Partial | Planned · **Code:** `<path>`, `<path>` · **Related:** [Chapter](../0N_*.md)

## 1. Overview
What the feature does, which actors (host, players, spectators) interact with it, and why it exists.

## 2. User Experience
- **Operator Console (iPad / Mac):** controls, states, modals.
- **Spectator Projector:** what audiences see on TV/projector.
- **Hardware Feedback:** WS2812 LED ring animations and Web Audio cues.

## 3. Rules & Behaviour
Exact FSM states, press handling, tie-breaking, scoring formulas, timers, and lockouts verified against source code constants.

## 4. Configuration & Persistence
Configurable parameters, default values, and `localStorage` / `IndexedDB` / `NVS` persistence keys.

## 5. Technical Architecture
Key modules/hooks/components, Tauri IPC commands/events, and serial/ESP-NOW opcodes (include a Mermaid diagram where helpful).

## 6. Localization
Key EN/RU UI terms and `useI18n.ts` key prefixes.

## 7. Limitations & Edge Cases
Known constraints, platform differences (iPadOS vs macOS), and linked `TD-NNN` items.

## 8. Acceptance Checklist
- [ ] Verifiable behavioural criterion 1
- [ ] Verifiable behavioural criterion 2
```

---

## Final Report Template (Return to Parent Agent)

```markdown
## Summary
## Files Changed
| File | Type (new / updated) | Summary |
| :--- | :--- | :--- |

## Code-vs-Doc Discrepancies Found
- `<doc>` said X, `<code file>` implements Y

## Open Questions & Assumptions
## Memory Notes
(format: `docs/memory-bank/README.md` §4, or `- none`)
```

