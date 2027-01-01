import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Check, Search } from 'lucide-react';
import type { RestrictionEnzyme } from '../types/primer';
import { formatDuplexCutSite } from '../data/restrictionEnzymes';
import {
  findCompatibleStickyEnds,
  findIsoschizomers,
  getMethylationInfo,
  getOptimalTempNote,
  IUPAC_CODES,
  scanRestrictionSites,
} from '../utils/restrictionScanner';
import type { ColorPalette } from '../utils/themePalettes';

type EnzymeSetFilter = 'unique6' | 'unique' | 'cutters' | 'noncutters' | 'all';

interface EnzymeInspectorTabProps {
  sequence: string;
  enzymes: RestrictionEnzyme[];
  fwdOverhang: string;
  revOverhang: string;
  onAssignFwd: (name: string) => void;
  onAssignRev: (name: string) => void;
  palette: ColorPalette;
}

export function EnzymeInspectorTab({
  sequence,
  enzymes,
  fwdOverhang,
  revOverhang,
  onAssignFwd,
  onAssignRev,
  palette,
}: EnzymeInspectorTabProps) {
  const [query, setQuery] = useState('');
  const [setFilter, setSetFilter] = useState<EnzymeSetFilter>('unique6');
  const [selectedName, setSelectedName] = useState<string>('EcoRI');
  const [showIupac, setShowIupac] = useState(false);
  const [copied, setCopied] = useState(false);

  const hits = useMemo(() => scanRestrictionSites(sequence, enzymes), [sequence, enzymes]);

  const counts = useMemo(() => {
    const unique6 = hits.filter((h) => h.count === 1 && h.enzyme.site.length >= 6).length;
    const unique = hits.filter((h) => h.count === 1).length;
    const cutters = hits.filter((h) => h.count > 0).length;
    const noncutters = hits.filter((h) => h.count === 0).length;
    return { unique6, unique, cutters, noncutters, all: hits.length };
  }, [hits]);

  const filteredHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hits
      .filter((h) => {
        if (setFilter === 'unique6' && !(h.count === 1 && h.enzyme.site.length >= 6)) return false;
        if (setFilter === 'unique' && h.count !== 1) return false;
        if (setFilter === 'cutters' && h.count === 0) return false;
        if (setFilter === 'noncutters' && h.count > 0) return false;
        if (!q) return true;
        return (
          h.enzyme.name.toLowerCase().includes(q) ||
          h.enzyme.site.toLowerCase().includes(q) ||
          h.enzyme.stickyEnd.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.enzyme.name.localeCompare(b.enzyme.name));
  }, [hits, query, setFilter]);

  const activeHit = useMemo(() => {
    return (
      hits.find((h) => h.enzyme.name === selectedName) ??
      filteredHits[0] ??
      hits[0] ??
      null
    );
  }, [hits, filteredHits, selectedName]);

  const selectedIndex = filteredHits.findIndex((h) => h.enzyme.name === activeHit?.enzyme.name);

  const stepEnzyme = (delta: number) => {
    if (filteredHits.length === 0) return;
    const cur = selectedIndex >= 0 ? selectedIndex : 0;
    const next = (cur + delta + filteredHits.length) % filteredHits.length;
    setSelectedName(filteredHits[next].enzyme.name);
  };

  const activeEnzyme = activeHit?.enzyme ?? null;
  const duplex = activeEnzyme ? formatDuplexCutSite(activeEnzyme) : null;
  const meth = activeEnzyme ? getMethylationInfo(activeEnzyme) : null;
  const iso = activeEnzyme ? findIsoschizomers(activeEnzyme, enzymes) : [];
  const compat = activeEnzyme ? findCompatibleStickyEnds(activeEnzyme, enzymes) : [];
  const optTempNote = activeEnzyme ? getOptimalTempNote(activeEnzyme.name) : null;

  const copySite = async () => {
    if (!activeEnzyme) return;
    await navigator.clipboard.writeText(activeEnzyme.site);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find enzymes, sites, overhangs…"
              className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-[var(--accent)]"
            />
          </div>

          <select
            aria-label="Enzyme filter set"
            value={setFilter}
            onChange={(e) => setSetFilter(e.target.value as EnzymeSetFilter)}
            className="h-9 px-3 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
          >
            <option value="unique6">Unique 6+ Cutters ({counts.unique6})</option>
            <option value="unique">All Unique Cutters ({counts.unique})</option>
            <option value="cutters">All Cutters ({counts.cutters})</option>
            <option value="noncutters">Non-Cutters ({counts.noncutters})</option>
            <option value="all">All 108 Enzymes ({counts.all})</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowIupac((v) => !v)}
          className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 transition-colors"
        >
          {showIupac ? 'Hide DNA Letter Codes' : 'DNA Letter Codes'}
        </button>
      </div>

      {showIupac && (
        <div className="surface-card p-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5 text-xs">
          {IUPAC_CODES.map((c) => (
            <div key={c.code} className="bg-slate-50 dark:bg-slate-800/70 rounded-md px-2.5 py-2">
              <span className="font-mono-tabular font-semibold" style={{ color: palette.accent }}>
                {c.code}
              </span>
              <span className="ml-1.5 font-medium text-slate-800 dark:text-slate-100">{c.meaning}</span>
              <div className="text-[10.5px] font-mono-tabular text-slate-500 dark:text-slate-400">{c.bases}</div>
            </div>
          ))}
        </div>
      )}

      {/* Split Panel: Table Left, Inspector Card Right */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-4 items-start">
        {/* Cutters Table */}
        <div className="surface-card overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Restriction Sites on Active Sequence
            </span>
            <span className="font-mono-tabular">{filteredHits.length} shown</span>
          </div>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3.5 py-2 font-semibold">Enzyme</th>
                  <th className="px-3 py-2 font-semibold text-center">Sites</th>
                  <th className="px-3 py-2 font-semibold">Location (bp)</th>
                  <th className="px-3 py-2 font-semibold">Sticky End</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHits.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                      No enzymes match this filter on the current template. Try &ldquo;All Cutters&rdquo; or &ldquo;All 108 Enzymes&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredHits.map((hit) => {
                    const isSel = activeHit?.enzyme.name === hit.enzyme.name;
                    return (
                      <tr
                        key={hit.enzyme.name}
                        onClick={() => setSelectedName(hit.enzyme.name)}
                        className={`cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-[var(--fwd-soft)]'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <td className="px-3.5 py-2 font-semibold italic text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {hit.enzyme.name}
                          {hit.enzyme.name === fwdOverhang && (
                            <span className="ml-1.5 not-italic text-[10px] font-mono-tabular" style={{ color: palette.fwd }}>F</span>
                          )}
                          {hit.enzyme.name === revOverhang && (
                            <span className="ml-1 not-italic text-[10px] font-mono-tabular" style={{ color: palette.rev }}>R</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-mono-tabular text-slate-700 dark:text-slate-300">
                          {hit.count}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 max-w-[160px] truncate">
                          {hit.positions.length > 0 ? hit.positions.join(', ') : '—'}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular text-[11px] whitespace-nowrap">
                          <span
                            style={{
                              color:
                                hit.enzyme.overhangType === '5prime'
                                  ? palette.fwd
                                  : hit.enzyme.overhangType === '3prime'
                                  ? palette.cpg
                                  : undefined,
                            }}
                            className={hit.enzyme.overhangType === 'blunt' ? 'text-slate-500 dark:text-slate-400' : 'font-medium'}
                          >
                            {hit.enzyme.stickyEnd}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* SnapGene-Inspired Enzyme Inspector Card */}
        {activeEnzyme && duplex && meth && activeHit && (
          <div className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepEnzyme(-1)}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Previous enzyme"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepEnzyme(1)}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Next enzyme"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <h2 className="text-2xl font-bold tracking-tight italic" style={{ color: palette.accent }}>
                {activeEnzyme.name}
              </h2>
              <button
                type="button"
                onClick={copySite}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy Site'}
              </button>
            </div>

            {/* Classic Two-Strand Cut Diagram Box */}
            <div
              className="rounded-lg px-5 py-4 font-mono-tabular text-base leading-relaxed overflow-x-auto border"
              style={{
                backgroundColor: palette.isDark ? '#1A160B' : '#FEFCE8',
                borderColor: palette.isDark ? '#423819' : '#FDE68A',
                color: palette.isDark ? '#FEF3C7' : '#713F12',
              }}
            >
              <div className="whitespace-pre">{duplex.top}</div>
              <div className="whitespace-pre opacity-85">{duplex.bottom}</div>
            </div>

            {/* Scientific Metadata Strip */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Overhang Type: </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {activeEnzyme.overhangType === 'blunt'
                    ? 'Blunt'
                    : activeEnzyme.overhangType === '5prime'
                    ? `5' Sticky (${activeEnzyme.stickyEnd.replace("5' ", '')})`
                    : `3' Sticky (${activeEnzyme.stickyEnd.replace("3' ", '')})`}
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-500 dark:text-slate-400">
                  {activeHit.isPalindromic ? 'Palindromic' : 'Non-palindromic'}:{' '}
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {activeEnzyme.site.length} bp
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Incubation: </span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {activeEnzyme.tempC} °C
                </span>
                {optTempNote && (
                  <span className="ml-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                    ({optTempNote})
                  </span>
                )}
              </div>
              <div className="text-right">
                <span className="text-slate-500 dark:text-slate-400">Cuts on template: </span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {activeHit.count} {activeHit.count === 1 ? 'site' : 'sites'}
                </span>
              </div>
            </div>

            {/* Methylation Sensitivity */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-lg p-3 space-y-1 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-100 mb-1">Methylation Sensitivity</div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Dam (GATC)</span>
                <span className="font-mono-tabular text-slate-800 dark:text-slate-200 text-right">{meth.dam}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Dcm (CCWGG)</span>
                <span className="font-mono-tabular text-slate-800 dark:text-slate-200 text-right">{meth.dcm}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">CpG (CG)</span>
                <span className="font-mono-tabular text-slate-800 dark:text-slate-200 text-right">{meth.cpg}</span>
              </div>
            </div>

            {/* Isoschizomers & Compatible Sticky Ends */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Same Recognition Site ({iso.length})
                </div>
                {iso.length === 0 ? (
                  <p className="text-[11px] text-slate-400">None in 108-enzyme set</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {iso.map((e) => (
                      <button
                        key={e.name}
                        type="button"
                        onClick={() => setSelectedName(e.name)}
                        className="px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:border-[var(--accent)] text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800"
                      >
                        {e.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Compatible Sticky Ends ({compat.length})
                </div>
                {compat.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    {activeEnzyme.overhangType === 'blunt'
                      ? 'Blunt ends ligate to any blunt end'
                      : 'None in 108-enzyme set'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {compat.map((e) => (
                      <button
                        key={e.name}
                        type="button"
                        onClick={() => setSelectedName(e.name)}
                        className="px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:border-[var(--accent)] text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800"
                      >
                        {e.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Assign as Primer Overhangs */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onAssignFwd(activeEnzyme.name === fwdOverhang ? '' : activeEnzyme.name)}
                className="flex-1 h-9 px-3 text-xs font-medium rounded-lg text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: palette.fwd }}
              >
                {activeEnzyme.name === fwdOverhang ? `Remove Fwd (${activeEnzyme.name})` : `Set as 5' Fwd Overhang`}
              </button>
              <button
                type="button"
                onClick={() => onAssignRev(activeEnzyme.name === revOverhang ? '' : activeEnzyme.name)}
                className="flex-1 h-9 px-3 text-xs font-medium rounded-lg text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: palette.rev }}
              >
                {activeEnzyme.name === revOverhang ? `Remove Rev (${activeEnzyme.name})` : `Set as 5' Rev Overhang`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
