#!/usr/bin/env bash
set -euo pipefail

# Build standalone offline OligoForge app (.deb + .AppImage) for Ubuntu ARM64 (22.04 / 24.04)
# Supports ARM64 laptops, Apple Silicon Ubuntu VMs (UTM/Parallels/Asahi), Raspberry Pi 4/5, and ARM workstations.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Checking architecture..."
ARCH="$(uname -m)"
if [[ "$ARCH" != "aarch64" && "$ARCH" != "arm64" ]]; then
  echo "WARNING: Detected architecture '$ARCH'. Recommended to run natively on Ubuntu ARM64 (aarch64)."
fi

echo "==> Installing Ubuntu ARM64 native WebKitGTK & bundling dependencies..."
sudo apt-get update
sudo apt-get install -y \
  build-essential \
  curl \
  wget \
  file \
  patchelf \
  pkg-config \
  libssl-dev \
  libxdo-dev \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev

if ! command -v rustup >/dev/null 2>&1; then
  echo "==> Installing Rust via rustup..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  # shellcheck source=/dev/null
  source "$HOME/.cargo/env"
fi

echo "==> Installing JS dependencies & building offline web bundle..."
npm install
npm run build

echo "==> Generating native Linux icon set..."
npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png

echo "==> Building OligoForge (.deb + .AppImage) for Ubuntu ARM64..."
npx --yes @tauri-apps/cli@2 build --bundles deb,appimage

echo ""
echo "Build complete!"
echo "  .deb package:    src-tauri/target/release/bundle/deb/"
echo "  .AppImage file:  src-tauri/target/release/bundle/appimage/"
echo "Install .deb with: sudo apt install ./src-tauri/target/release/bundle/deb/*.deb"
echo "Or make AppImage executable: chmod +x *.AppImage && ./OligoForge*.AppImage"
