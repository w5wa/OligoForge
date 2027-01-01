import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  HardDriveDownload,
  Laptop,
  Monitor,
  Terminal,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DESKTOP_PACKAGING_FILES,
  MACOS_ARM64_CMD,
  UBUNTU_APT_CMD,
  UBUNTU_ARM64_CMD,
} from '../data/desktopPackagingSource';
import { detectRuntimeEnvironment } from '../utils/engineClient';

type ModalTab = 'quick' | 'macos' | 'ubuntu';

interface DesktopAppsModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstall: () => Promise<boolean>;
}

export function DesktopAppsModal({
  open,
  onClose,
  isInstallable,
  isInstalled,
  onInstall,
}: DesktopAppsModalProps) {
  const env = detectRuntimeEnvironment();
  const [tab, setTab] = useState<ModalTab>('quick');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const macScript = DESKTOP_PACKAGING_FILES.find((f) => f.id === 'macos')!;
  const ubuntuScript = DESKTOP_PACKAGING_FILES.find((f) => f.id === 'ubuntu')!;
  const tauriConf = DESKTOP_PACKAGING_FILES.find((f) => f.id === 'tauri-conf')!;
  const ciWorkflow = DESKTOP_PACKAGING_FILES.find((f) => f.id === 'ci')!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Offline and Standalone Desktop Apps"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            <img
              src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
              alt="OligoForge app icon"
              className="w-12 h-12 rounded-xl shadow-sm border border-slate-200/70 dark:border-slate-700"
            />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                Offline &amp; Standalone Desktop Apps
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Mac Silicon (M1–M4) &amp; Ubuntu ARM64 · Runs 100% offline with local primer engine
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'quick', label: 'Instant Offline App', icon: HardDriveDownload },
              { id: 'macos', label: 'Mac Silicon (.dmg)', icon: Laptop },
              { id: 'ubuntu', label: 'Ubuntu ARM64 (.deb)', icon: Terminal },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[var(--accent)] text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {/* Status bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <WifiOff className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                <strong>Local offline engine active:</strong> All 4 PCR modes, SantaLucia thermodynamics, CpG mapping &amp; 108 enzymes run with zero internet.
              </span>
            </div>
            <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              {env.platformLabel}
            </span>
          </div>

          {tab === 'quick' && (
            <div className="space-y-4">
              {isInstalled ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-xs text-emerald-900 dark:text-emerald-200">
                  <strong>Installed as a standalone app.</strong> OligoForge is running in its own window with offline caching and local primer design enabled.
                </div>
              ) : isInstallable ? (
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-700 dark:text-slate-200">
                    <div className="font-semibold text-slate-900 dark:text-white">One-click standalone install ready</div>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                      Adds OligoForge to your Mac Dock / Applications or Ubuntu Launcher with full offline support.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await onInstall();
                      if (ok) onClose();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-white shadow-xs hover:opacity-90 transition-opacity whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Install Now
                  </button>
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                    <Laptop className="w-4 h-4 text-[var(--accent)]" />
                    Mac Silicon MacBook (M1–M4)
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>Safari 17+:</strong> Click <strong>File → Add to Dock…</strong> to install as an isolated macOS Dock app.</li>
                    <li><strong>Chrome / Edge / Brave:</strong> Click the install icon in the address bar (or <strong>Install Now</strong> above).</li>
                    <li>Once loaded once, OligoForge launches and computes primers completely offline.</li>
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                    <Monitor className="w-4 h-4 text-[var(--accent)]" />
                    Ubuntu ARM64 (22.04 / 24.04)
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>Chromium / Chrome / Edge:</strong> Open menu <strong>⋮ → Save and Share → Install page as app…</strong></li>
                    <li>Creates a native desktop window and app launcher entry with cached offline assets.</li>
                    <li>Works identically on ARM64 laptops, UTM/Parallels VMs, and Raspberry Pi 4/5.</li>
                  </ul>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Need a native <strong>.dmg / .app</strong> or <strong>.deb / .AppImage</strong> binary installer (no browser chrome)? Switch to the <strong>Mac Silicon</strong> or <strong>Ubuntu ARM64</strong> tabs for the ready-to-run Tauri v2 build scripts and GitHub Actions workflow.
              </div>
            </div>
          )}

          {tab === 'macos' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Packages the offline web build and bundled primer engine inside a lightweight native macOS WebKit app (<strong>aarch64-apple-darwin</strong>, ~10 MB) with an ad-hoc signed <code className="font-mono-tabular">OligoForge.app</code> and <code className="font-mono-tabular">.dmg</code> installer.
              </p>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  1. Prerequisites (one-time on MacBook)
                </div>
                <CodeSnippet
                  text="xcode-select --install"
                  copied={copiedKey === 'xcode'}
                  onCopy={() => copy('xcode-select --install', 'xcode')}
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  2. Build Native Apple Silicon .dmg &amp; .app
                </div>
                <CodeSnippet
                  text={MACOS_ARM64_CMD}
                  copied={copiedKey === 'mac-cmd'}
                  onCopy={() => copy(MACOS_ARM64_CMD, 'mac-cmd')}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Output: <code className="font-mono-tabular">src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/</code>. Rust &amp; icons are configured automatically if missing.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <DownloadChip label={macScript.filename} onClick={() => downloadFile(macScript.filename, macScript.content)} />
                <DownloadChip label={tauriConf.filename} onClick={() => downloadFile(tauriConf.filename, tauriConf.content)} />
                <DownloadChip label={ciWorkflow.filename} onClick={() => downloadFile(ciWorkflow.filename, ciWorkflow.content)} />
              </div>
            </div>
          )}

          {tab === 'ubuntu' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Packages OligoForge natively for <strong>Ubuntu 22.04 / 24.04 ARM64</strong> (<code className="font-mono-tabular">aarch64-unknown-linux-gnu</code>) as both an installable <code className="font-mono-tabular">.deb</code> package and a portable <code className="font-mono-tabular">.AppImage</code>. Compatible with Apple Silicon Linux VMs, Asahi, and Raspberry Pi 4/5.
              </p>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  1. Install native WebKitGTK libraries (one-time)
                </div>
                <CodeSnippet
                  text={UBUNTU_APT_CMD}
                  copied={copiedKey === 'apt'}
                  onCopy={() => copy(UBUNTU_APT_CMD, 'apt')}
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  2. Build Native Ubuntu ARM64 .deb &amp; .AppImage
                </div>
                <CodeSnippet
                  text={UBUNTU_ARM64_CMD}
                  copied={copiedKey === 'ubu-cmd'}
                  onCopy={() => copy(UBUNTU_ARM64_CMD, 'ubu-cmd')}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Install with <code className="font-mono-tabular">sudo apt install ./src-tauri/target/release/bundle/deb/*.deb</code> or run the portable <code className="font-mono-tabular">.AppImage</code> directly.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <DownloadChip label={ubuntuScript.filename} onClick={() => downloadFile(ubuntuScript.filename, ubuntuScript.content)} />
                <DownloadChip label={tauriConf.filename} onClick={() => downloadFile(tauriConf.filename, tauriConf.content)} />
                <DownloadChip label={ciWorkflow.filename} onClick={() => downloadFile(ciWorkflow.filename, ciWorkflow.content)} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CodeSnippet({
  text,
  copied,
  onCopy,
}: {
  text: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-2 rounded-lg bg-slate-900 text-slate-100 px-3.5 py-2.5 border border-slate-800">
      <code className="font-mono-tabular text-[11px] leading-relaxed break-all">{text}</code>
      <button
        type="button"
        onClick={onCopy}
        className="shrink-0 p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        title="Copy command"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

function DownloadChip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
    >
      <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
      {label}
    </button>
  );
}
