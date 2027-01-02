# Quest Hub Agent Guidelines & Rules Index

This directory defines the coding standards, documentation workflow, subagent roles, and memory-bank protocol for the **Quest Hub Multi-Device Platform** (`driver-app/` + `firmware/` + `examples/`).

---

## Start Here: the Memory Bank

`docs/memory-bank/` is the project's long-term implementation memory (English, agent-facing):

1. [`docs/memory-bank/README.md`](../docs/memory-bank/README.md) — protocol, template & feature index.
2. `active-context.md` → `glossary.md` → relevant `features/NN-*.md` → `conventions-and-patterns.md`, `gotchas.md`, `decisions.md`.

Protocol ([`rules/memory-bank.md`](rules/memory-bank.md)): **recall** before acting → every subagent report ends with **`## Memory Notes`** → only **`memory-bank-curator`** writes the memory bank. Integrity & relative-path check: `scripts/check-memory-bank.sh`.

---

## Subagent Roles (`.agents/agents/`)

| Agent | Subfolder Docs | Owns |
| :--- | :--- | :--- |
| [`driver-developer`](agents/driver-developer.md) | [`agents/driver-developer/`](agents/driver-developer/README.md) | `driver-app/` Rust workspace (`quest-driver-protocol`, `quest-driver-core`, `quest-driver-app` GPUI, packaging, `skill/quest-driver/`) |
| [`firmware-developer`](agents/firmware-developer.md) | [`agents/firmware-developer/`](agents/firmware-developer/README.md) | `firmware/libs/` (`quest_link`, `quest_led_fx`), `firmware/receiver/`, `firmware/devices/*` (`button-box`, `toy-bomb`, `quest-box`) |
| [`architect-reviewer`](agents/architect-reviewer.md) | [`agents/architect-reviewer/`](agents/architect-reviewer/README.md) | Design plans, cross-tier protocol & code reviews → `docs/reviews/` |
| [`qa-analyst`](agents/qa-analyst.md) | [`agents/qa-analyst/`](agents/qa-analyst/README.md) | Build battery (`cargo test`/`clippy`, `scripts/build-all-firmware.sh`), virtual-device E2E verification |
| [`spec-writer`](agents/spec-writer.md) | [`agents/spec-writer/`](agents/spec-writer/README.md) | English platform & device docs (`docs/en/`, `README.md`) |
| [`memory-bank-curator`](agents/memory-bank-curator.md) | [`agents/memory-bank-curator/`](agents/memory-bank-curator/README.md) | `docs/memory-bank/` (single writer) |

---

## Modular Rule Documents

1. [Memory Bank Protocol](rules/memory-bank.md) *(always on)*
   - Recall → Memory Notes → single-writer curator.
2. [Subagent Delegation](rules/subagent-delegation.md) *(always on)*
   - Role table and standard workflow.
3. [Modular Architecture & File Size](rules/modular-architecture-and-file-size.md)
   - 800-line ceiling, Rust/firmware split patterns, single-source protocol definitions.
4. [Documentation Workflow & Markdown Path Rules](rules/documentation-language-workflow.md) *(always on)*
   - Strictly relative paths in all `.md` files (never `file://` or absolute `/Users/...` paths); English-only platform docs.

---

## Technical Documentation Hub

| Chapter | Document | Core Topic |
| :---: | :--- | :--- |
| **01** | [`docs/en/01_architecture.md`](../docs/en/01_architecture.md) | System design, hardware topologies, IPC |
| **03** | [`docs/en/03_serial_protocol.md`](../docs/en/03_serial_protocol.md) | Serial/BLE ASCII protocol, ESP-NOW binary structs, opcodes |
| **04** | [`docs/en/04_setup_and_build.md`](../docs/en/04_setup_and_build.md) | Toolchain requirements, PlatformIO, Rust driver builds |
| **06** | [`docs/en/06_troubleshooting.md`](../docs/en/06_troubleshooting.md) | Connectivity diagnostics, permissions, power & sleep debugging |
| **07** | [`docs/en/07_driver_protocol.md`](../docs/en/07_driver_protocol.md) | Driver App HTTP/WS/MCP `v1` protocol |
| **Features** | [`docs/en/features/README.md`](../docs/en/features/README.md) | Platform & hardware feature specifications (`01`–`04`, `12`) |
