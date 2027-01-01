import { useState } from 'react';
import { Download, Laptop } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DesktopAppsModal } from './DesktopAppsModal';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [open, setOpen] = useState(false);

  // When already running as an installed standalone desktop/PWA app, hide the install CTA
  // and provide only a quiet icon button for ARM64 packaging scripts if desired.
  if (isInstalled) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Offline desktop packaging info"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Laptop className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Offline</span>
        </button>
        <DesktopAppsModal
          open={open}
          onClose={() => setOpen(false)}
          isInstallable={false}
          isInstalled={true}
          onInstall={install}
        />
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'border-[var(--accent)] text-[var(--accent)] bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-900/40'
            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
        title="Install offline or build standalone Mac Silicon & Ubuntu ARM64 apps"
      >
        {isInstallable ? <Download className="w-3.5 h-3.5" /> : <Laptop className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline">{isInstallable ? 'Install App' : 'Offline App'}</span>
      </button>

      <DesktopAppsModal
        open={open}
        onClose={() => setOpen(false)}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        onInstall={install}
      />
    </>
  );
}
