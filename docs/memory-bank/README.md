# Memory Bank

The memory bank is the project's **long-term, implementation-level memory** for
humans and AI agents across the **Quest Hub Multi-Device Platform**
(`driver-app/`, `firmware/`, and `examples/`).

> [!IMPORTANT]
> The memory bank describes **the code as it is now**. `docs/en/` describes the
> platform for users and builders; the memory bank describes how the code
> *actually* works. When they disagree, the code wins for the memory bank.

## 1. Structure

| File | Purpose | Read when |
| :--- | :--- | :--- |
| [`README.md`](README.md) | This protocol and index | Always first |
| [`project-context.md`](project-context.md) | Product in one page: purpose, actors, hardware, stack | Starting any task |
| [`active-context.md`](active-context.md) | Current state, recent changes, next steps | Starting any task |
| [`architecture.md`](architecture.md) | System map: tiers, data flow, IPC, protocols | Design / cross-cutting work |
| [`codebase-map.md`](codebase-map.md) | Directory/module → responsibility, hotspots, where to put new code | Before touching unfamiliar code |
| [`conventions-and-patterns.md`](conventions-and-patterns.md) | Proven patterns across Rust driver & C++ firmware | Before writing code |
| [`glossary.md`](glossary.md) | Domain + technical vocabulary | When a term is unclear; when naming things |
| [`decisions.md`](decisions.md) | Architecture Decision Log (`ADR-NNN`) | Before changing an established approach |
| [`gotchas.md`](gotchas.md) | Pitfalls, past bugs, non-obvious invariants (`GOT-NNN`) | Before coding / debugging |
| [`features/`](features/) | Per-feature implementation memory | Before working on that feature |

## 2. Read & Write Protocol

1. Read `README.md`, `active-context.md`, and the relevant `features/NN-*.md`.
2. Read `conventions-and-patterns.md` and `gotchas.md` before writing code.
3. Only `memory-bank-curator` writes `docs/memory-bank/` during normal feature work; all other agents end their report with `## Memory Notes`.
4. All Markdown links must be strictly relative; run `./scripts/check-memory-bank.sh` after editing.
5. Engineering records and documentation are **English only**.

## 3. Feature Index

| # | Feature | Memory file |
| :--- | :--- | :--- |
| 01 | Serial & BLE transport | [features/01-serial-ble-transport.md](features/01-serial-ble-transport.md) |
| 02 | Receiver hub firmware | [features/02-receiver-hub-firmware.md](features/02-receiver-hub-firmware.md) |
| 03 | Button box firmware | [features/03-button-box-firmware.md](features/03-button-box-firmware.md) |
| 04 | Device registry & test mode | [features/04-device-registry-and-test-mode.md](features/04-device-registry-and-test-mode.md) |
| xx | Build & release | [features/xx-build-and-release.md](features/xx-build-and-release.md) |

_Last curated: 2027-01-02 (Phase 1 monorepo cleanup & multi-device firmware foundation)_
