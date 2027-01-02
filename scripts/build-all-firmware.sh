#!/usr/bin/env bash
# Builds and validates all ESP32 firmwares in the monorepo.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

TARGETS=(
  "receiver:firmware/receiver:esp32dev"
  "button-box:firmware/devices/button-box:esp32-c3-devkitm-1"
  "toy-bomb:firmware/devices/toy-bomb:esp32-c3-supermini"
  "quest-box:firmware/devices/quest-box:esp32-s3-devkitc1-n16r8"
)

MAX_OTA_BYTES=1966080

for entry in "${TARGETS[@]}"; do
  IFS=':' read -r name dir env <<< "$entry"
  echo "=== Building $name ($dir, env=$env) ==="
  pio run -d "$ROOT/$dir" -e "$env"

  bin_path="$ROOT/$dir/.pio/build/$env/firmware.bin"
  python3 - "$name" "$bin_path" "$MAX_OTA_BYTES" <<'PY'
import pathlib, sys
name, path_s, max_s = sys.argv[1], sys.argv[2], int(sys.argv[3])
p = pathlib.Path(path_s)
if not p.is_file():
    raise SystemExit(f"ERROR: missing binary for {name}: {p}")
data = p.read_bytes()
size = len(data)
if size < 32 or size > max_s:
    raise SystemExit(f"ERROR: {name} binary size {size} out of OTA range (32..={max_s})")
if data[0] != 0xE9:
    raise SystemExit(f"ERROR: {name} binary missing ESP32 magic 0xE9 (got 0x{data[0]:02X})")
print(f"OK: {name} -> {size} bytes ({size * 100.0 / max_s:.1f}% of OTA slot), magic=0x{data[0]:02X}")
PY
done

echo "=== All firmwares built and validated ==="
