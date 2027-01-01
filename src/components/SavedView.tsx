import { useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import type { PcrMode, SavedPrimerRecord } from '../types/primer';
import { OligoOrderExport } from './OligoOrderExport';

interface SavedViewProps {
  records: SavedPrimerRecord[];
  onDelete: (id: string) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onInspectInDimers: (fwd: string, rev: string) => void;
}

export function SavedView({ records, onDelete, onUpdateNotes, onInspectInDimers }: SavedViewProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | PcrMode>('all');

  const filtered = records.filter((r) => {
    if (modeFilter !== 'all' && r.mode !== modeFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      r.label.toLowerCase().includes(q) ||
      r.sequenceName.toLowerCase().includes(q) ||
      r.notes.toLowerCase().includes(q) ||
      r.pair.forward.seq.toLowerCase().includes(q) ||
      (r.pair.reverse?.seq.toLowerCase().includes(q) ?? false)
    );
  });

  const exportCsv = () => {
    const header = ['Label', 'Mode', 'Template', 'Fwd_5to3', 'Fwd_Tm', 'Rev_5to3', 'Rev_Tm', 'Product_bp', 'Score', 'Notes'];
    const rows = filtered.map((r) => [
      csvCell(r.label),
      r.mode,
      csvCell(r.sequenceName),
      r.pair.forward.fullSeqWithOverhang,
      r.pair.forward.tm.toFixed(2),
      r.pair.reverse?.fullSeqWithOverhang ?? '',
      r.pair.reverse?.tm.toFixed(2) ?? '',
      String(r.pair.productSize),
      r.pair.score.toFixed(1),
      csvCell(r.notes),
    ]);
    const csv = [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'oligoforge-saved-primers.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">Saved Primer Library</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Stored locally in this browser · {records.length} saved {records.length === 1 ? 'pair' : 'pairs'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <OligoOrderExport savedRecords={filtered} label="Order Sheet" />
          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-800 dark:text-slate-100 rounded-md whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, template, notes, or sequence…"
            className="w-full h-9 pl-9 pr-3 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
          {(['all', 'standard', 'realtime', 'bisulphite', 'sequencing'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm capitalize whitespace-nowrap shrink-0 transition-colors ${
                modeFilter === m
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m === 'realtime' ? 'Real-Time' : m}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card py-16 px-6 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No saved primer pairs match</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Save pairs from the Design tab to organize benchtop orders and add experimental notes.
          </p>
        </div>
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Pair / Template</th>
                <th className="px-3 py-2.5 font-semibold">Forward (5&apos;→3&apos;)</th>
                <th className="px-3 py-2.5 font-semibold">Reverse (5&apos;→3&apos;)</th>
                <th className="px-3 py-2.5 font-semibold text-right">Product</th>
                <th className="px-3 py-2.5 font-semibold text-right">Tm F / R</th>
                <th className="px-3 py-2.5 font-semibold">Notes</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{rec.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {rec.mode} · {rec.sequenceName}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono-tabular text-[11px] max-w-[210px] break-all" style={{ color: 'var(--fwd-color)' }}>
                    {rec.pair.forward.fullSeqWithOverhang}
                  </td>
                  <td className="px-3 py-3 font-mono-tabular text-[11px] text-slate-800 dark:text-slate-200 max-w-[210px] break-all">
                    {rec.pair.reverse?.fullSeqWithOverhang ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {rec.pair.productSize} bp
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {rec.pair.forward.tm.toFixed(1)} / {rec.pair.reverse ? rec.pair.reverse.tm.toFixed(1) : '—'} °C
                  </td>
                  <td className="px-3 py-3 min-w-[160px]">
                    <input
                      type="text"
                      value={rec.notes}
                      onChange={(e) => onUpdateNotes(rec.id, e.target.value)}
                      placeholder="Add note…"
                      className="w-full h-7 px-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800"
                    />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => onInspectInDimers(rec.pair.forward.seq, rec.pair.reverse?.seq ?? '')}
                      className="text-xs font-medium hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      Analyze
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(rec.id)}
                      className="inline-flex items-center p-1 text-slate-400 hover:text-rose-600 transition-colors"
                      aria-label={`Delete ${rec.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function csvCell(str: string): string {
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
