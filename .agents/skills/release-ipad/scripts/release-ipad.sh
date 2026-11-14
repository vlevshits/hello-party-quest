#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"
HOST_APP_DIR="$WORKSPACE_ROOT/host-app"
APPLE_GEN_DIR="$HOST_APP_DIR/src-tauri/gen/apple"

VERSION_ARG="${1:-patch}"
EXPORT_METHOD="${2:-app-store-connect}"

echo "=================================================="
echo "🚀 Quest Hub iPad Release Pipeline"
echo "=================================================="

# 1. Bump version
node "$SCRIPT_DIR/bump-version.js" "$VERSION_ARG"

# 2. Regenerate Xcode project with xcodegen
echo ""
echo "⚙️  Regenerating Xcode project with xcodegen..."
(cd "$APPLE_GEN_DIR" && xcodegen generate)

# 3. Build frontend bundle
echo ""
echo "📦 Building frontend assets (tsc && vite build)..."
(cd "$HOST_APP_DIR" && npm run build)

# 4. Build signed iOS package
echo ""
echo "🔨 Compiling signed iOS/iPad release (npx tauri ios build --export-method $EXPORT_METHOD)..."
(cd "$HOST_APP_DIR" && npx tauri ios build --ignore-version-mismatches --export-method "$EXPORT_METHOD")

# 5. Mirror App Store Connect export artifacts into build/appstore/ when applicable
BUILD_DIR="$APPLE_GEN_DIR/build"
if [ "$EXPORT_METHOD" = "app-store-connect" ] && [ -f "$BUILD_DIR/arm64/Hello Party Quest.ipa" ]; then
  APPSTORE_DIR="$BUILD_DIR/appstore"
  mkdir -p "$APPSTORE_DIR"
  cp -f \
    "$BUILD_DIR/arm64/Hello Party Quest.ipa" \
    "$BUILD_DIR/DistributionSummary.plist" \
    "$BUILD_DIR/ExportOptions.plist" \
    "$BUILD_DIR/Packaging.log" \
    "$APPSTORE_DIR/"
fi

echo ""
echo "=================================================="
echo "✅ iPad Release Build Completed Successfully!"
echo "📦 IPA Output: $APPLE_GEN_DIR/build/arm64/Hello Party Quest.ipa"
if [ "$EXPORT_METHOD" = "app-store-connect" ]; then
  echo "📦 App Store:  $APPLE_GEN_DIR/build/appstore/Hello Party Quest.ipa"
fi
echo "📦 Archive:    $APPLE_GEN_DIR/build/quest-hub_iOS.xcarchive"
echo "=================================================="
