# Driver Developer — Checklist

- Keep protocol changes synchronized across `quest-driver-protocol`, `quest-driver-core/src/codec.rs`, `simulator.rs`, `llms.txt`, and `docs/en/07_driver_protocol.md`.
- Maintain strict Active Controller lease invariants and automatic `RESTORE_STANDBY` on unexpected disconnect.
- Validate all firmware OTA binaries for ESP32 magic byte (`0xE9`), `min_spiffs.csv` size bound (`<= 1,966,080` bytes), and SHA-256 when available.
- Never allow path traversal in firmware cache filenames.
- Keep `POST /mcp` loopback-only by default.
- Never block the GPUI UI thread with serial, BLE, or network I/O.
- Keep source files modular (recommended 200–500 lines, hard ceiling 800 lines).
