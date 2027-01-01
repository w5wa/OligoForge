export interface DesktopScriptFile {
  id: 'macos' | 'ubuntu' | 'ci' | 'tauri-conf';
  filename: string;
  label: string;
  content: string;
}

export const MACOS_ARM64_CMD = `chmod +x desktop/build-macos-arm64.sh && ./desktop/build-macos-arm64.sh`;

export const UBUNTU_ARM64_CMD = `chmod +x desktop/build-ubuntu-arm64.sh && ./desktop/build-ubuntu-arm64.sh`;

export const UBUNTU_APT_CMD = `sudo apt-get update && sudo apt-get install -y build-essential curl wget file patchelf pkg-config libssl-dev libxdo-dev libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev`;

export const DESKTOP_PACKAGING_FILES: DesktopScriptFile[] = [
  {
    id: 'macos',
    filename: 'build-macos-arm64.sh',
    label: 'Apple Silicon (.dmg / .app)',
    content: `#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "ERROR: Run this script on macOS (Apple Silicon MacBook or macos-14 CI runner)." >&2
  exit 1
fi

if ! xcode-select -p >/dev/null 2>&1; then
  echo "ERROR: Xcode Command Line Tools required. Run: xcode-select --install" >&2
  exit 1
fi

if ! command -v rustup >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  source "$HOME/.cargo/env"
fi

rustup target add aarch64-apple-darwin
npm install
npm run build
npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png
npx --yes @tauri-apps/cli@2 build --target aarch64-apple-darwin --bundles dmg,app

APP_PATH="src-tauri/target/aarch64-apple-darwin/release/bundle/macos/OligoForge.app"
[[ -d "$APP_PATH" ]] && codesign --force --deep --sign - "$APP_PATH" || true
echo "Done! Drag OligoForge.app to /Applications."
`,
  },
  {
    id: 'ubuntu',
    filename: 'build-ubuntu-arm64.sh',
    label: 'Ubuntu ARM64 (.deb / .AppImage)',
    content: `#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

sudo apt-get update
sudo apt-get install -y \\
  build-essential curl wget file patchelf pkg-config libssl-dev libxdo-dev \\
  libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev

if ! command -v rustup >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  source "$HOME/.cargo/env"
fi

npm install
npm run build
npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png
npx --yes @tauri-apps/cli@2 build --bundles deb,appimage

echo "Done! Install with: sudo apt install ./src-tauri/target/release/bundle/deb/*.deb"
`,
  },
  {
    id: 'tauri-conf',
    filename: 'tauri.conf.json',
    label: 'Tauri v2 Config',
    content: JSON.stringify(
      {
        $schema: 'https://schema.tauri.app/config/2',
        productName: 'OligoForge',
        version: '1.0.0',
        identifier: 'io.oligoforge.desktop',
        build: {
          beforeBuildCommand: 'npm run build',
          beforeDevCommand: 'npm run dev',
          devUrl: 'http://localhost:3000',
          frontendDist: '../dist',
        },
        app: {
          withGlobalTauri: false,
          windows: [
            {
              title: 'OligoForge — Offline PCR Primer Design',
              width: 1380,
              height: 880,
              minWidth: 960,
              minHeight: 640,
              resizable: true,
              center: true,
            },
          ],
        },
        bundle: {
          active: true,
          targets: ['dmg', 'app', 'deb', 'appimage'],
          icon: [
            'icons/32x32.png',
            'icons/128x128.png',
            'icons/128x128@2x.png',
            'icons/icon.icns',
            'icons/icon.ico',
          ],
          macOS: {
            minimumSystemVersion: '11.0',
            signingIdentity: '-',
          },
          linux: {
            deb: {
              depends: ['libwebkit2gtk-4.1-0', 'libgtk-3-0', 'libayatana-appindicator3-1'],
            },
          },
        },
      },
      null,
      2
    ),
  },
  {
    id: 'ci',
    filename: 'desktop-release.yml',
    label: 'GitHub Actions ARM64 Build',
    content: `name: Build Standalone Offline Desktop Apps (ARM64)
on:
  workflow_dispatch:
  push:
    tags: ['v*']
jobs:
  macos-apple-silicon:
    runs-on: macos-14
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - uses: dtolnay/rust-toolchain@stable
        with: { targets: aarch64-apple-darwin }
      - run: npm install && npm run build
      - run: npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png
      - run: npx --yes @tauri-apps/cli@2 build --target aarch64-apple-darwin --bundles dmg,app
      - uses: actions/upload-artifact@v4
        with:
          name: OligoForge-macOS-AppleSilicon-arm64
          path: |
            src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/*.dmg
            src-tauri/target/aarch64-apple-darwin/release/bundle/macos/*.app
  ubuntu-arm64:
    runs-on: ubuntu-24.04-arm
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - uses: dtolnay/rust-toolchain@stable
      - run: sudo apt-get update && sudo apt-get install -y build-essential patchelf pkg-config libssl-dev libxdo-dev libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev
      - run: npm install && npm run build
      - run: npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png
      - run: npx --yes @tauri-apps/cli@2 build --bundles deb,appimage
      - uses: actions/upload-artifact@v4
        with:
          name: OligoForge-Ubuntu-ARM64
          path: |
            src-tauri/target/release/bundle/deb/*.deb
            src-tauri/target/release/bundle/appimage/*.AppImage
`,
  },
];
