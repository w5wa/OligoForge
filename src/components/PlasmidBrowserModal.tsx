import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PlasmidFamily, PlasmidRecord } from '../types/primer';
import {
  getAllAvailablePlasmids,
  lookupAddgeneById,
  removeCachedPlasmid,
  savePlasmidToCache,
} from '../utils/addgeneClient';
import { parseSequenceFile } from '../utils/genbankParser';

interface PlasmidBrowserModalProps {
  open: boolean;
  onClose: () => void;
  activePlasmidId: string | null;
  onSelectPlasmid: (plasmid: PlasmidRecord) => void;
}

function isSafeAddgeneUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'www.addgene.org';
  } catch {
    return false;
  }
}

const FAMILY_TABS: { id: PlasmidFamily | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'cloning', label: 'Core Cloning' },
  { id: 'crispr', label: 'CRISPR / Cas9' },
  { id: 'packaging', label: 'Packaging' },
  { id: 'reporter', label: 'Reporters' },
  { id: 'custom', label: 'Cached / Imported' },
];

export function PlasmidBrowserModal({
  open,
  onClose,
  activePlasmidId,
  onSelectPlasmid,
}: PlasmidBrowserModalProps) {
  const [plasmids, setPlasmids] = useState<PlasmidRecord[]>(() => getAllAvailablePlasmids());
  const [family, setFamily] = useState<PlasmidFamily | 'all'>('all');
  const [query, setQuery] = useState('');
  const [addgeneInput, setAddgeneInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupNotice, setLookupNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return plasmids.filter((p) => {
      if (family !== 'all' && p.family !== family) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.purpose.toLowerCase().includes(q) ||
        p.bacterialResistance.toLowerCase().includes(q) ||
        (p.addgeneId ? String(p.addgeneId).includes(q) : false)
      );
    });
  }, [plasmids, family, query]);

  if (!open) return null;

  const refreshList = () => setPlasmids(getAllAvailablePlasmids());

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupLoading(true);
    setLookupNotice(null);
    try {
      const resp = await lookupAddgeneById(addgeneInput);
      refreshList();
      if (resp.record) {
        setLookupNotice({ tone: resp.status === 'live' ? 'ok' : 'warn', text: resp.message });
        if (resp.record.sequence.length >= 20) {
          onSelectPlasmid(resp.record);
        }
      } else {
        setLookupNotice({ tone: 'err', text: resp.message });
      }
    } catch (err) {
      setLookupNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Enter a valid numeric Addgene ID.',
      });
    } finally {
      setLookupLoading(false);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setLookupNotice(null);
    try {
      const text = await file.text();
      const rec = parseSequenceFile(file.name, text);
      savePlasmidToCache(rec);
      refreshList();
      setLookupNotice({
        tone: 'ok',
        text: `Imported ${rec.name} (${rec.lengthBp.toLocaleString()} bp, ${rec.features.length} features) and saved offline.`,
      });
      onSelectPlasmid(rec);
    } catch (err) {
      setLookupNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse plasmid file.',
      });
    }
  };

  const handleRemoveCached = (id: string) => {
    removeCachedPlasmid(id);
    refreshList();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Addgene Plasmid Library"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
              Addgene Plasmid Library
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              10 curated reference plasmids · Live Addgene HTML lookup (no API key needed) with offline cache · .gb/.fasta import
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close plasmid library"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Lookup + GenBank Import Bar */}
        <div className="px-6 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleLookup} className="flex items-center gap-2 flex-1 min-w-[260px]">
              <input
                type="text"
                inputMode="numeric"
                value={addgeneInput}
                onChange={(e) => setAddgeneInput(e.target.value)}
                placeholder="Addgene ID (e.g. 52961, 42230, 12260)"
                className="flex-1 px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="px-4 py-2 text-xs font-medium text-white rounded-lg hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {lookupLoading ? 'Looking up…' : 'Look up ID'}
              </button>
            </form>

            <input
              ref={fileRef}
              type="file"
              accept=".gb,.gbk,.genbank,.fasta,.fa,.fna,.seq,.txt"
              className="hidden"
              onChange={(e) => {
                void handleImportFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Import .gb / .fasta
            </button>
          </div>

          {lookupNotice && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                lookupNotice.tone === 'ok'
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : lookupNotice.tone === 'warn'
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              }`}
            >
              {lookupNotice.text}
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {FAMILY_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFamily(t.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  family === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-xs min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by name, ID, marker…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.length === 0 ? (
            <div className="md:col-span-2 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No plasmids match your filter. Try another family tab, look up an Addgene ID, or import a local .gb/.fasta file.
            </div>
          ) : (
            filtered.map((p) => {
              const isActive = activePlasmidId === p.id;
              const hasSequence = p.sequence.length >= 20;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isActive
                      ? 'border-[var(--accent)] bg-blue-50/30 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                        {p.name}
                      </h3>
                      {isSafeAddgeneUrl(p.sourceUrl) && (
                        <a
                          href={p.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 hover:text-[var(--accent)] shrink-0"
                          title="Open Addgene page"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                      {p.addgeneId && <span>#{p.addgeneId}</span>}
                      {p.addgeneId && <span aria-hidden="true">·</span>}
                      <span>{p.lengthBp ? `${p.lengthBp.toLocaleString()} bp` : 'Size unknown'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{p.bacterialResistance}</span>
                      {p.mammalianSelection && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{p.mammalianSelection}</span>
                        </>
                      )}
                    </div>

                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {p.purpose}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.sequenceVerified
                        ? 'Full sequence verified'
                        : hasSequence
                          ? 'Representative scaffold map'
                          : 'Metadata only — import .gb'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {p.source !== 'catalog' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCached(p.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Remove from local cache"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!hasSequence}
                        onClick={() => {
                          onSelectPlasmid(p);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-white hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
                        style={{ backgroundColor: 'var(--accent)' }}
                      >
                        {isActive && <Check className="w-3.5 h-3.5" />}
                        {isActive ? 'Loaded' : hasSequence ? 'Load Plasmid' : 'Needs .gb'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
