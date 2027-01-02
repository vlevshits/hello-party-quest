# Role-Based Subagent Delegation

This workspace defines custom subagents in `.agents/agents/`. When a piece of
work matches a role, delegate it to that subagent instead of doing it inline.

| Work type | Subagent |
| :--- | :--- |
| New/changed requirements, English platform & device specs (`docs/en/`, `README.md`) | `spec-writer` |
| Rust driver app (`driver-app/`): `quest-driver-protocol`, `quest-driver-core` (serial, BLE, codec, simulator, OTA, MCP), `quest-driver-app` (GPUI), packaging, `skill/quest-driver/` | `driver-developer` |
| ESP32 firmware (`firmware/libs/`, `firmware/receiver/`, `firmware/devices/*`): ESP-NOW, BLE NUS, serial protocol, NVS, OTA, device peripherals, PlatformIO | `firmware-developer` |
| Feature design/planning, architecture decisions, code review, cross-tier protocol consistency, security/robustness review | `architect-reviewer` |
| Test plans, build verification (`cargo test`/`clippy`, `./scripts/build-all-firmware.sh`), virtual-device E2E, DoD verification | `qa-analyst` |
| Memory bank & glossary upkeep: implementation memory, glossary, architecture/codebase maps, decision log, gotchas, active context | `memory-bank-curator` |

## Standard Feature Workflow

R. **Recall** — read `docs/memory-bank/active-context.md`, relevant `features/NN-*.md`, `glossary.md`, and `gotchas.md`.
0. **Specify** — `spec-writer` updates `docs/en/` (and `README.md` if affected).
1. **Design** — `architect-reviewer` produces the technical plan across `firmware/` ↔ `driver-app/` ↔ `examples/`.
2. **Implement** — `firmware-developer` first when wire protocol or firmware changes, then `driver-developer`.
3. **Review** — `architect-reviewer` reviews changes; blocker/major findings go back to the owning developer.
4. **Verify** — `qa-analyst` runs `cargo clippy`/`test`, `./scripts/build-all-firmware.sh`, and `./scripts/check-memory-bank.sh`.
5. **Close** — update `docs/technical-debt.md` and `docs/en/` to match shipped code.
6. **Remember** — `memory-bank-curator` updates `docs/memory-bank/` with all `## Memory Notes` and runs `./scripts/check-memory-bank.sh`.
