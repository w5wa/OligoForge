import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, FileSpreadsheet } from 'lucide-react';
import type { PrimerPair, SavedPrimerRecord } from '../types/primer';
import { formatOligoOrderSheet, type OligoVendor } from '../utils/molecularBiology';

interface OligoOrderExportProps {
  pairs?: { namePrefix: string; pair: PrimerPair }[];
  savedRecords?: SavedPrimerRecord[];
  label?: string;
}

const VENDOR_PRESETS: Record<OligoVendor, { label: string; scales: string[]; purifications: string[] }> = {
  idt: {
    label: 'IDT Bulk Upload',
    scales: ['25nm', '100nm', '250nm', '1um'],
    purifications: ['STD', 'HPLC', 'PAGE'],
  },
  sigma: {
    label: 'Sigma / Merck',
    scales: ['0.025', '0.05', '0.2', '1.0'],
    purifications: ['DST', 'HPLC', 'PAGE'],
  },
};

export function OligoOrderExport({ pairs, savedRecords, label = 'Order Sheet' }: OligoOrderExportProps) {
  const [open, setOpen] = useState(false);
  const [vendor, setVendor] = useState<OligoVendor>('idt');
  const [scale, setScale] = useState(VENDOR_PRESETS.idt.scales[0]);
  const [purification, setPurification] = useState(VENDOR_PRESETS.idt.purifications[0]);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleVendorChange = (v: OligoVendor) => {
    setVendor(v);
    setScale(VENDOR_PRESETS[v].scales[0]);
    setPurification(VENDOR_PRESETS[v].purifications[0]);
  };

  const items = savedRecords ?? pairs ?? [];
  const oligoCount = items.reduce((sum, item) => sum + (item.pair.reverse ? 2 : 1), 0);

  const buildText = (delim: ',' | '\t') =>
    savedRecords
      ? formatOligoOrderSheet(savedRecords, vendor, scale, purification, delim)
      : formatOligoOrderSheet(pairs ?? [], vendor, scale, purification, delim);

  const handleDownload = () => {
    const csv = buildText(',');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oligoforge-${vendor}-order.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildText('\t'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        disabled={oligoCount === 0}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
      >
        <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent)]" />
        {label}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-4 z-40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Export Vendor Order Sheet
            </span>
            <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              {oligoCount} oligo{oligoCount === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['idt', 'sigma'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => handleVendorChange(v)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  vendor === v
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {v === 'idt' ? 'IDT' : 'Sigma / Merck'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10.5px] text-slate-500 dark:text-slate-400 mb-1">Scale</label>
              <select
                value={scale}
                onChange={(e) => setScale(e.target.value)}
                className="w-full px-2 py-1.5 text-xs font-mono-tabular rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {VENDOR_PRESETS[vendor].scales.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-500 dark:text-slate-400 mb-1">Purification</label>
              <select
                value={purification}
                onChange={(e) => setPurification(e.target.value)}
                className="w-full px-2 py-1.5 text-xs font-mono-tabular rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {VENDOR_PRESETS[vendor].purifications.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy TSV'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-white hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
