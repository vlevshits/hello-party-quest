#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DRIVER_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
CARGO_TOML="$DRIVER_DIR/Cargo.toml"
DIST_DIR="$DRIVER_DIR/dist"
APP_NAME="Quest Hub Driver"
APP_DIR="$DIST_DIR/${APP_NAME}.app"
ARCH="$(uname -m)"

OFFLINE=0
SKIP_BUILD=0
REGEN_ICON=0

for arg in "$@"; do
  case "$arg" in
    --offline)
      OFFLINE=1
      ;;
    --skip-build)
      SKIP_BUILD=1
      ;;
    --regen-icon)
      REGEN_ICON=1
      ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: $0 [--offline] [--skip-build] [--regen-icon]" >&2
      exit 1
      ;;
  esac
done

if [ -n "${DRIVER_VERSION:-}" ]; then
  VERSION="$DRIVER_VERSION"
else
  VERSION="$(awk '
    /^\[workspace\.package\]/ { in_ws=1; next }
    /^\[/ && in_ws { in_ws=0 }
    in_ws && /^version[[:space:]]*=/ {
      gsub(/.*=[[:space:]]*"|".*/, "", $0)
      print $0
      exit
    }
  ' "$CARGO_TOML")"
fi

if [ -z "$VERSION" ]; then
  echo "Failed to extract version from $CARGO_TOML" >&2
  exit 1
fi

ICNS_PATH="$SCRIPT_DIR/AppIcon.icns"
BG_PATH="$SCRIPT_DIR/dmg-background.png"
BG_2X_PATH="$SCRIPT_DIR/dmg-background@2x.png"
BG_TIFF_PATH="$SCRIPT_DIR/dmg-background.tiff"

if [ "$REGEN_ICON" -eq 1 ] || [ ! -f "$ICNS_PATH" ] || [ ! -f "$BG_TIFF_PATH" ]; then
  echo "Generating macOS icon and HiDPI DMG background..."
  python3 "$SCRIPT_DIR/generate_icon.py"
  iconutil -c icns "$SCRIPT_DIR/AppIcon.iconset" -o "$ICNS_PATH"
  rm -rf "$SCRIPT_DIR/AppIcon.iconset"
  tiffutil -cathidpicheck "$BG_PATH" "$BG_2X_PATH" -out "$BG_TIFF_PATH"
fi

if [ "$SKIP_BUILD" -eq 0 ]; then
  echo "Building release binaries..."
  CARGO_ARGS=(build --release --manifest-path "$CARGO_TOML" -p quest-driver-app --bin quest-driver-app --bin quest-driver-mcp)
  if [ "$OFFLINE" -eq 1 ]; then
    CARGO_ARGS+=(--offline)
  fi
  cargo "${CARGO_ARGS[@]}"
fi

APP_BIN="$DRIVER_DIR/target/release/quest-driver-app"
MCP_BIN="$DRIVER_DIR/target/release/quest-driver-mcp"

if [ ! -x "$APP_BIN" ] || [ ! -x "$MCP_BIN" ]; then
  echo "Release binaries missing in $DRIVER_DIR/target/release/" >&2
  exit 1
fi

echo "Assembling $APP_DIR (version $VERSION)..."
rm -rf "$APP_DIR"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"

cp "$APP_BIN" "$APP_DIR/Contents/MacOS/quest-driver-app"
cp "$MCP_BIN" "$APP_DIR/Contents/MacOS/quest-driver-mcp"
chmod +x "$APP_DIR/Contents/MacOS/quest-driver-app" "$APP_DIR/Contents/MacOS/quest-driver-mcp"

cp "$ICNS_PATH" "$APP_DIR/Contents/Resources/AppIcon.icns"
sed "s/__VERSION__/${VERSION}/g" "$SCRIPT_DIR/Info.plist.template" > "$APP_DIR/Contents/Info.plist"
printf 'APPL????' > "$APP_DIR/Contents/PkgInfo"

SIGN_ID="${SIGN_IDENTITY:--}"
echo "Signing app bundle (identity: $SIGN_ID)..."
if [ "$SIGN_ID" = "-" ]; then
  codesign --force --deep --sign - "$APP_DIR"
else
  codesign --force --options runtime --timestamp --sign "$SIGN_ID" "$APP_DIR/Contents/MacOS/quest-driver-mcp"
  codesign --force --options runtime --timestamp --sign "$SIGN_ID" "$APP_DIR/Contents/MacOS/quest-driver-app"
  codesign --force --options runtime --timestamp --sign "$SIGN_ID" "$APP_DIR"
fi
codesign --verify --deep --strict "$APP_DIR"

DMG_NAME="Quest-Hub-Driver-${VERSION}-${ARCH}.dmg"
DMG_PATH="$DIST_DIR/$DMG_NAME"
TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/quest-driver-dmg.XXXXXX")"
STAGING_DIR="$TMP_ROOT/staging"
RW_DMG="$TMP_ROOT/rw.dmg"
MOUNT_DIR=""
ATTACHED_DEV=""

cleanup() {
  if [ -n "$ATTACHED_DEV" ]; then
    hdiutil detach "$ATTACHED_DEV" -quiet >/dev/null 2>&1 || hdiutil detach "$ATTACHED_DEV" -force >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP_ROOT"
}
trap cleanup EXIT

mkdir -p "$STAGING_DIR/.background"
cp -R "$APP_DIR" "$STAGING_DIR/"
ln -s /Applications "$STAGING_DIR/Applications"
cp "$BG_TIFF_PATH" "$STAGING_DIR/.background/background.tiff"
cp "$ICNS_PATH" "$STAGING_DIR/.VolumeIcon.icns"

echo "Creating read-write disk image..."
hdiutil create \
  -volname "$APP_NAME" \
  -srcfolder "$STAGING_DIR" \
  -ov \
  -format UDRW \
  -fs HFS+ \
  "$RW_DMG" >/dev/null

ATTACH_OUT="$(hdiutil attach -readwrite -noverify -noautoopen "$RW_DMG")"
ATTACHED_DEV="$(printf '%s\n' "$ATTACH_OUT" | awk '/^\/dev\// { print $1; exit }')"
MOUNT_DIR="$(printf '%s\n' "$ATTACH_OUT" | awk -F'\t' '/\/Volumes\// { print $NF; exit }')"

if [ -z "$ATTACHED_DEV" ] || [ -z "$MOUNT_DIR" ] || [ ! -d "$MOUNT_DIR" ]; then
  echo "Failed to attach RW DMG under /Volumes (dev='$ATTACHED_DEV', mnt='$MOUNT_DIR')" >&2
  exit 1
fi
echo "Configuring Finder layout on $MOUNT_DIR..."

if command -v SetFile >/dev/null 2>&1; then
  SetFile -a C "$MOUNT_DIR" || true
  SetFile -a V "$MOUNT_DIR/.background" "$MOUNT_DIR/.VolumeIcon.icns" || true
fi

# Best-effort Finder layout configuration targeting exact mounted volume alias (never fail headless CI runs)
if ! osascript <<EOF >/dev/null
set dmgFolder to (POSIX file "$MOUNT_DIR") as alias
set bgFile to (POSIX file "$MOUNT_DIR/.background/background.tiff") as alias
tell application "Finder"
  tell item dmgFolder
    open
    set current view of container window to icon view
    set toolbar visible of container window to false
    set statusbar visible of container window to false
    set the bounds of container window to {200, 140, 860, 568}
    set viewOptions to the icon view options of container window
    set arrangement of viewOptions to not arranged
    set icon size of viewOptions to 96
    set text size of viewOptions to 13
    set label position of viewOptions to bottom
    set background picture of viewOptions to bgFile
    set position of item "${APP_NAME}.app" of container window to {180, 214}
    set position of item "Applications" of container window to {480, 214}
    close
    open
    update without registering applications
    delay 2
    close
  end tell
end tell
EOF
then
  echo "Warning: Finder DMG layout skipped" >&2
fi

for _ in 1 2 3 4 5; do
  [ -f "$MOUNT_DIR/.DS_Store" ] && break
  sleep 1
done

sync
for attempt in 1 2 3 4 5; do
  if hdiutil detach "$ATTACHED_DEV" -quiet >/dev/null 2>&1; then
    ATTACHED_DEV=""
    break
  fi
  sleep 1
done
if [ -n "$ATTACHED_DEV" ]; then
  hdiutil detach "$ATTACHED_DEV" -force
  ATTACHED_DEV=""
fi

echo "Compressing final DMG -> $DMG_PATH..."
rm -f "$DMG_PATH"
hdiutil convert "$RW_DMG" -format UDZO -imagekey zlib-level=9 -o "$DMG_PATH" >/dev/null
if [ "$SIGN_ID" != "-" ]; then
  echo "Signing DMG (identity: $SIGN_ID)..."
  codesign --force --timestamp --sign "$SIGN_ID" "$DMG_PATH"
fi
hdiutil verify "$DMG_PATH"

echo "Packaged:"
ls -lh "$DIST_DIR"
