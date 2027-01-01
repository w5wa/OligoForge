#!/usr/bin/env bash
set -euo pipefail

# Build standalone offline OligoForge app (.app + .dmg) for Apple Silicon MacBook (M1/M2/M3/M4)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Checking prerequisites for Apple Silicon (aarch64-apple-darwin)..."
if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "ERROR: macOS .dmg/.app builds must run on macOS (Apple Silicon MacBook or macos-14 CI runner)." >&2
  exit 1
fi

if ! xcode-select -p >/dev/null 2>&1; then
  echo "ERROR: Xcode Command Line Tools required. Run: xcode-select --install" >&2
  exit 1
fi

if ! command -v rustup >/dev/null 2>&1; then
  echo "==> Installing Rust via rustup..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  # shellcheck source=/dev/null
  source "$HOME/.cargo/env"
fi

echo "==> Adding Apple Silicon target..."
rustup target add aarch64-apple-darwin

echo "==> Installing JS dependencies & building offline web bundle..."
npm install
npm run build

echo "==> Generating native macOS .icns and icon set..."
npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png

echo "==> Building OligoForge.app and OligoForge.dmg for Apple Silicon (aarch64-apple-darwin)..."
npx --yes @tauri-apps/cli@2 build --target aarch64-apple-darwin --bundles dmg,app

APP_PATH="src-tauri/target/aarch64-apple-darwin/release/bundle/macos/OligoForge.app"
DMG_DIR="src-tauri/target/aarch64-apple-darwin/release/bundle/dmg"

if [[ -d "$APP_PATH" ]]; then
  echo "==> Applying ad-hoc signature for local macOS Gatekeeper launch..."
  codesign --force --deep --sign - "$APP_PATH" || true
fi

echo ""
echo "Build complete!"
echo "  App bundle: $APP_PATH"
echo "  DMG installer directory: $DMG_DIR"
echo "Tip: Drag OligoForge.app to /Applications. Runs 100% offline with zero server required."
