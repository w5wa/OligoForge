import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { DesignParams, RestrictionEnzyme } from '../types/primer';
import { formatDuplexCutSite } from '../data/restrictionEnzymes';

interface CloningOrfPanelProps {
  enzymes: RestrictionEnzyme[];
  fwdOverhang: string;
  revOverhang: string;
  keepInFrame: boolean;
  onChange: (next: Partial<DesignParams>) => void;
}

type OverhangFilter = 'all' | '5prime' | '3prime' | 'blunt';

export function CloningOrfPanel({
  enzymes,
  fwdOverhang,
  revOverhang,
  keepInFrame,
  onChange,
}: CloningOrfPanelProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<OverhangFilter>('all');

  const fwdEnz = useMemo(
    () => enzymes.find((e) => e.name.toLowerCase() === fwdOverhang.toLowerCase()) ?? null,
    [enzymes, fwdOverhang]
  );
  const revEnz = useMemo(
    () => enzymes.find((e) => e.name.toLowerCase() === revOverhang.toLowerCase()) ?? null,
    [enzymes, revOverhang]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enzymes.filter((e) => {
      if (typeFilter !== 'all' && e.overhangType !== typeFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.site.toLowerCase().includes(q) ||
        e.stickyEnd.toLowerCase().includes(q) ||
        e.cutDiagram.toLowerCase().includes(q)
      );
    });
  }, [enzymes, query, typeFilter]);

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {enzymes.length} restriction enzymes with sticky-end cleavage sites &amp; 5&apos; clamps.
        </p>
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={keepInFrame}
            onChange={(e) => onChange({ keepInFrame: e.target.checked })}
            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-[var(--accent)]"
          />
          Keep ORF in-frame
        </label>
      </div>

      {/* Selected Fwd / Rev dropdowns + sticky-end duplex cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SelectedEnzymeCard
          label="5' Forward Site"
          value={fwdOverhang}
          enzyme={fwdEnz}
          enzymes={enzymes}
          onSelect={(val) => onChange({ fwdOverhang: val })}
        />
        <SelectedEnzymeCard
          label="5' Reverse Site"
          value={revOverhang}
          enzyme={revEnz}
          enzymes={enzymes}
          onSelect={(val) => onChange({ revOverhang: val })}
        />
      </div>

      {/* Search + Overhang Type Filter */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search enzyme, site, or sticky end…"
              className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800"
            />
          </div>
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: 'All' },
                { id: '5prime', label: "5' Sticky" },
                { id: '3prime', label: "3' Sticky" },
                { id: 'blunt', label: 'Blunt' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded-sm whitespace-nowrap shrink-0 transition-colors ${
                  typeFilter === opt.id
                    ? 'bg-white dark:bg-slate-700 text-[var(--accent)] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable 108-Enzyme Sticky-End Table */}
        <div className="max-h-52 overflow-auto border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-2.5 py-1.5 font-semibold">Enzyme</th>
                <th className="px-2 py-1.5 font-semibold">Recognition / Cut</th>
                <th className="px-2 py-1.5 font-semibold">Sticky End</th>
                <th className="px-2 py-1.5 font-semibold text-right">Temp</th>
                <th className="px-2 py-1.5 font-semibold text-right">Assign</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-slate-400">
                    No matching restriction enzymes.
                  </td>
                </tr>
              ) : (
                filtered.map((enz) => {
                  const isFwd = enz.name === fwdOverhang;
                  const isRev = enz.name === revOverhang;
                  return (
                    <tr
                      key={enz.name}
                      className={isFwd || isRev ? 'bg-[var(--fwd-soft)]' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}
                    >
                      <td className="px-2.5 py-1.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {enz.name}
                      </td>
                      <td className="px-2 py-1.5 font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {enz.cutDiagram}
                      </td>
                      <td className="px-2 py-1.5 font-mono-tabular whitespace-nowrap">
                        <span
                          className={
                            enz.overhangType === '5prime'
                              ? 'text-blue-600 dark:text-blue-400'
                              : enz.overhangType === '3prime'
                              ? 'text-cyan-700 dark:text-cyan-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {enz.stickyEnd}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {enz.tempC} °C
                      </td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => onChange({ fwdOverhang: isFwd ? '' : enz.name })}
                          className={`px-1.5 py-0.5 text-[10px] font-medium rounded-sm border transition-colors ${
                            isFwd
                              ? 'bg-[var(--fwd-color)] text-white border-[var(--fwd-color)]'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[var(--fwd-color)] hover:text-[var(--fwd-color)]'
                          }`}
                        >
                          Fwd
                        </button>
                        <button
                          type="button"
                          onClick={() => onChange({ revOverhang: isRev ? '' : enz.name })}
                          className={`px-1.5 py-0.5 text-[10px] font-medium rounded-sm border transition-colors ${
                            isRev
                              ? 'bg-[var(--rev-color)] text-white border-[var(--rev-color)]'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[var(--rev-color)] hover:text-[var(--rev-color)]'
                          }`}
                        >
                          Rev
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="text-[10.5px] text-slate-400 dark:text-slate-500 font-mono-tabular flex justify-between">
          <span>Showing {filtered.length} of {enzymes.length} enzymes</span>
          <span>▲▼ indicate cleavage sites · Buffer column blank per source table</span>
        </div>
      </div>
    </div>
  );
}

function SelectedEnzymeCard({
  label,
  value,
  enzyme,
  enzymes,
  onSelect,
}: {
  label: string;
  value: string;
  enzyme: RestrictionEnzyme | null;
  enzymes: RestrictionEnzyme[];
  onSelect: (val: string) => void;
}) {
  const duplex = enzyme ? formatDuplexCutSite(enzyme) : null;

  return (
    <div className="bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700 rounded-lg p-2.5 space-y-2">
      <div>
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">{label}</label>
        <select
          value={value}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:border-[var(--accent)]"
        >
          <option value="">None</option>
          {enzymes.map((ez) => (
            <option key={ez.name} value={ez.name}>
              {ez.name} ({ez.site} · {ez.stickyEnd})
            </option>
          ))}
        </select>
      </div>
      {enzyme && duplex && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded px-2 py-1.5 font-mono-tabular text-[10.5px] leading-snug">
          <div className="text-slate-800 dark:text-slate-100 whitespace-pre overflow-x-auto">{duplex.top}</div>
          <div className="text-slate-500 dark:text-slate-400 whitespace-pre overflow-x-auto">{duplex.bottom}</div>
          <div className="mt-1 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span>{enzyme.stickyEnd}</span>
            <span>{enzyme.tempC} °C · 5&apos; clamp {enzyme.clamp}</span>
          </div>
        </div>
      )}
    </div>
  );
}
