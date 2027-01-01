import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, FlaskConical } from 'lucide-react';
import type { CpgIsland, PcrMode, RestrictionEnzyme, SequenceAnalysis } from '../types/primer';
import { getMethylationInfo, scanRestrictionSites } from '../utils/restrictionScanner';
import type { ColorPalette } from '../utils/themePalettes';

interface CpgIslandsTabProps {
  analysis: SequenceAnalysis;
  enzymes: RestrictionEnzyme[];
  mode: PcrMode;
  onSwitchToBisulphite: () => void;
  palette: ColorPalette;
}

type CpgSortKey = 'start' | 'length' | 'gcPct' | 'cpgCount' | 'expectedCpg' | 'obsExp' | 'density';

interface MethylationSiteNote {
  enzymeName: string;
  site: string;
  positionsInRegion: number[];
  cpgStatus: string;
  damStatus: string;
  dcmStatus: string;
  isBlockedByCpg: boolean;
  isInsensitiveCpg: boolean;
}

interface IslandEnriched {
  id: string;
  label: string;
  island: CpgIsland;
  cpgPositions: number[];
  meanSpacingBp: number;
  sensitiveSites: MethylationSiteNote[];
  blockedEnzymes: MethylationSiteNote[];
  insensitiveEnzymes: MethylationSiteNote[];
  damDcmOverlaps: MethylationSiteNote[];
  summaryNote: string;
}

function computeTemplateCpgStats(seq: string) {
  const clean = seq.toUpperCase().replace(/[^ACGTN]/g, '');
  let cCount = 0;
  let gCount = 0;
  let cpgCount = 0;
  let nonCpgC = 0;
  const cpgPositions: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === 'C') {
      cCount++;
      if (i < clean.length - 1 && clean[i + 1] === 'G') {
        cpgCount++;
        cpgPositions.push(i + 1);
      } else {
        nonCpgC++;
      }
    } else if (ch === 'G') {
      gCount++;
    }
  }

  const length = Math.max(1, clean.length);
  const gcPct = ((cCount + gCount) / length) * 100;
  const expectedCpg = (cCount * gCount) / length;
  const obsExp = expectedCpg > 0 ? cpgCount / expectedCpg : 0;
  const cpgDensityPer100bp = (cpgCount / length) * 100;

  return {
    length: clean.length,
    cCount,
    gCount,
    gcPct,
    cpgCount,
    expectedCpg,
    obsExp,
    cpgDensityPer100bp,
    nonCpgC,
    cpgPositions,
    passesGgf: clean.length >= 200 && gcPct >= 50 && obsExp >= 0.6,
    passesTakaiJones: clean.length >= 500 && gcPct >= 55 && obsExp >= 0.65,
  };
}

export function CpgIslandsTab({
  analysis,
  enzymes,
  mode,
  onSwitchToBisulphite,
  palette,
}: CpgIslandsTabProps) {
  const [sortKey, setSortKey] = useState<CpgSortKey>('start');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const templateStats = useMemo(
    () => computeTemplateCpgStats(analysis.cleanSequence),
    [analysis.cleanSequence]
  );

  // Pre-scan all 108 restriction enzymes once on the active template
  const allEnzymeHits = useMemo(
    () => scanRestrictionSites(analysis.cleanSequence, enzymes),
    [analysis.cleanSequence, enzymes]
  );

  const allMethylationHits = useMemo(() => {
    return allEnzymeHits
      .filter((h) => h.count > 0)
      .map((h) => {
        const meth = getMethylationInfo(h.enzyme);
        const isBlockedByCpg = meth.cpg.toLowerCase().includes('blocked by cpg');
        const isInsensitiveCpg = meth.cpg.toLowerCase().includes('insensitive');
        const hasDamOverlap =
          meth.dam.toLowerCase().includes('blocked') || meth.dam.toLowerCase().includes('requires');
        const hasDcmOverlap = meth.dcm.toLowerCase().includes('impaired');
        return {
          hit: h,
          meth,
          isBlockedByCpg,
          isInsensitiveCpg,
          hasDamOverlap,
          hasDcmOverlap,
        };
      });
  }, [allEnzymeHits]);

  const enrichedIslands: IslandEnriched[] = useMemo(() => {
    return analysis.cpgIslands.map((raw, idx) => {
      // Ensure safe fallback if an older server response lacks extended fields
      const fallback = computeTemplateCpgStats(
        analysis.cleanSequence.slice(Math.max(0, raw.start - 1), raw.end)
      );
      const island: CpgIsland = {
        ...raw,
        cCount: raw.cCount ?? fallback.cCount,
        gCount: raw.gCount ?? fallback.gCount,
        expectedCpg: raw.expectedCpg ?? Math.round(fallback.expectedCpg * 100) / 100,
        cpgDensityPer100bp:
          raw.cpgDensityPer100bp ?? Math.round(fallback.cpgDensityPer100bp * 100) / 100,
        nonCpgC: raw.nonCpgC ?? fallback.nonCpgC,
        passesTakaiJones:
          raw.passesTakaiJones ?? (raw.length >= 500 && raw.gcPct >= 55 && raw.obsExp >= 0.65),
      };

      const cpgPositions = templateStats.cpgPositions.filter(
        (pos) => pos >= island.start && pos <= island.end
      );
      const meanSpacingBp =
        island.cpgCount > 1 ? Math.round((island.length / island.cpgCount) * 10) / 10 : island.length;

      const sensitiveSites: MethylationSiteNote[] = [];
      for (const entry of allMethylationHits) {
        const siteLen = entry.hit.enzyme.site.length;
        const inRegion = entry.hit.positions.filter(
          (pos) => pos <= island.end && pos + siteLen - 1 >= island.start
        );
        if (inRegion.length === 0) continue;
        if (entry.isBlockedByCpg || entry.isInsensitiveCpg || entry.hasDamOverlap || entry.hasDcmOverlap) {
          sensitiveSites.push({
            enzymeName: entry.hit.enzyme.name,
            site: entry.hit.enzyme.site,
            positionsInRegion: inRegion,
            cpgStatus: entry.meth.cpg,
            damStatus: entry.meth.dam,
            dcmStatus: entry.meth.dcm,
            isBlockedByCpg: entry.isBlockedByCpg,
            isInsensitiveCpg: entry.isInsensitiveCpg,
          });
        }
      }

      const blockedEnzymes = sensitiveSites.filter((s) => s.isBlockedByCpg);
      const insensitiveEnzymes = sensitiveSites.filter((s) => s.isInsensitiveCpg);
      const damDcmOverlaps = sensitiveSites.filter((s) => !s.isBlockedByCpg && !s.isInsensitiveCpg);

      const noteParts: string[] = [];
      if (blockedEnzymes.length > 0) {
        const names = blockedEnzymes.slice(0, 3).map((e) => e.enzymeName).join(', ');
        const more = blockedEnzymes.length > 3 ? ` +${blockedEnzymes.length - 3}` : '';
        noteParts.push(`CpG-blocked: ${names}${more}`);
      } else {
        noteParts.push('No CpG-blocked RE sites');
      }
      if (insensitiveEnzymes.length > 0) {
        noteParts.push(`CpG-insensitive: ${insensitiveEnzymes.map((e) => e.enzymeName).join(', ')}`);
      }
      if (island.obsExp >= 0.65 && island.cpgDensityPer100bp >= 4) {
        noteParts.push('High CpG density; avoid CpGs in bisulphite primers');
      } else {
        noteParts.push('Contains 5mC-mutable CpGs; monitor bisulphite primer overlap');
      }

      return {
        id: `CGI-${idx + 1}`,
        label: `CGI-${idx + 1}`,
        island,
        cpgPositions,
        meanSpacingBp,
        sensitiveSites,
        blockedEnzymes,
        insensitiveEnzymes,
        damDcmOverlaps,
        summaryNote: noteParts.join(' · '),
      };
    });
  }, [analysis.cpgIslands, analysis.cleanSequence, allMethylationHits, templateStats.cpgPositions]);

  const sortedIslands = useMemo(() => {
    const list = [...enrichedIslands];
    list.sort((a, b) => {
      let va = 0;
      let vb = 0;
      if (sortKey === 'start') {
        va = a.island.start;
        vb = b.island.start;
      } else if (sortKey === 'length') {
        va = a.island.length;
        vb = b.island.length;
      } else if (sortKey === 'gcPct') {
        va = a.island.gcPct;
        vb = b.island.gcPct;
      } else if (sortKey === 'cpgCount') {
        va = a.island.cpgCount;
        vb = b.island.cpgCount;
      } else if (sortKey === 'expectedCpg') {
        va = a.island.expectedCpg;
        vb = b.island.expectedCpg;
      } else if (sortKey === 'obsExp') {
        va = a.island.obsExp;
        vb = b.island.obsExp;
      } else if (sortKey === 'density') {
        va = a.island.cpgDensityPer100bp;
        vb = b.island.cpgDensityPer100bp;
      }
      return sortAsc ? va - vb : vb - va;
    });
    return list;
  }, [enrichedIslands, sortKey, sortAsc]);

  const activeIsland = useMemo(() => {
    if (!selectedId) return sortedIslands[0] ?? null;
    return sortedIslands.find((e) => e.id === selectedId) ?? sortedIslands[0] ?? null;
  }, [selectedId, sortedIslands]);

  const cpgInsideIslands = useMemo(() => {
    return enrichedIslands.reduce((sum, e) => sum + e.island.cpgCount, 0);
  }, [enrichedIslands]);

  const totalBlockedInIslands = useMemo(() => {
    const names = new Set<string>();
    for (const e of enrichedIslands) {
      for (const s of e.blockedEnzymes) names.add(s.enzymeName);
    }
    return names.size;
  }, [enrichedIslands]);

  const templateBlockedEnzymes = useMemo(
    () => allMethylationHits.filter((e) => e.isBlockedByCpg),
    [allMethylationHits]
  );

  const toggleSort = (key: CpgSortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(key === 'start');
    }
  };

  const exportCsv = () => {
    const header = [
      'Island',
      'Start_bp',
      'End_bp',
      'Length_bp',
      'C_Count',
      'G_Count',
      'GC_Pct',
      'Observed_CpG',
      'Expected_CpG',
      'Obs_Exp_Ratio',
      'CpG_Per_100bp',
      'Non_CpG_C',
      'GGF_1987',
      'Takai_Jones_2002',
      'Methylation_Sensitivity_Notes',
    ];
    const rows = sortedIslands.map((e) => [
      e.label,
      e.island.start,
      e.island.end,
      e.island.length,
      e.island.cCount,
      e.island.gCount,
      e.island.gcPct.toFixed(1),
      e.island.cpgCount,
      e.island.expectedCpg.toFixed(2),
      e.island.obsExp.toFixed(2),
      e.island.cpgDensityPer100bp.toFixed(2),
      e.island.nonCpgC,
      'Pass',
      e.island.passesTakaiJones ? 'Pass' : 'No',
      `"${(/^[=+\-@\t\r]/.test(e.summaryNote) ? `'${e.summaryNote}` : e.summaryNote).replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'oligoforge-cpg-islands.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const cpgSharePct =
    templateStats.cpgCount > 0 ? Math.min(100, (cpgInsideIslands / templateStats.cpgCount) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Whole-Template CpG Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card px-5 py-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Detected CpG Islands</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono-tabular tracking-tight" style={{ color: palette.cpg }}>
              {enrichedIslands.length}
            </span>
            <span className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500">
              {enrichedIslands.length === 1 ? 'region' : 'regions'}
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
            GGF (1987): ≥200 bp · GC ≥50% · O/E ≥0.60
          </div>
        </div>

        <div className="surface-card px-5 py-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Template CpG Dinucleotides</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono-tabular tracking-tight text-slate-900 dark:text-white">
              {templateStats.cpgCount}
            </span>
            <span className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500">CpG</span>
          </div>
          <div className="mt-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
            {cpgInsideIslands} in islands ({cpgSharePct.toFixed(0)}%) · {templateStats.nonCpgC} non-CpG C
          </div>
        </div>

        <div className="surface-card px-5 py-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Template Obs / Exp Ratio</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className="text-2xl font-semibold font-mono-tabular tracking-tight"
              style={{ color: templateStats.obsExp >= 0.6 ? palette.cpg : palette.accent }}
            >
              {templateStats.obsExp.toFixed(2)}
            </span>
            <span className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500">
              exp {templateStats.expectedCpg.toFixed(1)}
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
            GC {templateStats.gcPct.toFixed(1)}% · {templateStats.cpgDensityPer100bp.toFixed(2)} CpG/100 bp
          </div>
        </div>

        <div className="surface-card px-5 py-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">CpG-Blocked Cutters</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono-tabular tracking-tight text-amber-600 dark:text-amber-400">
              {enrichedIslands.length > 0 ? totalBlockedInIslands : templateBlockedEnzymes.length}
            </span>
            <span className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500">enzymes</span>
          </div>
          <div className="mt-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
            {enrichedIslands.length > 0
              ? 'Cutting inside detected islands'
              : 'Cutting across full template'}
          </div>
        </div>
      </div>

      {/* Main CpG Island Breakdown Table */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              CpG Island Breakdown Table
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
              Obs/Exp = (N<sub>CpG</sub> × L) / (N<sub>C</sub> × N<sub>G</sub>)
            </span>
          </div>
          <div className="flex items-center gap-2">
            {mode !== 'bisulphite' && (
              <button
                type="button"
                onClick={onSwitchToBisulphite}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 transition-colors"
              >
                <FlaskConical className="w-3.5 h-3.5" style={{ color: palette.cpg }} />
                Bisulphite Mode
              </button>
            )}
            <button
              type="button"
              onClick={exportCsv}
              disabled={sortedIslands.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 rounded-md whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Island</th>
                <SortTh label="Region (bp)" active={sortKey === 'start'} asc={sortAsc} onClick={() => toggleSort('start')} />
                <SortTh label="Length" active={sortKey === 'length'} asc={sortAsc} onClick={() => toggleSort('length')} align="right" />
                <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">C / G</th>
                <SortTh label="GC %" active={sortKey === 'gcPct'} asc={sortAsc} onClick={() => toggleSort('gcPct')} align="right" />
                <SortTh label="Obs CpG" active={sortKey === 'cpgCount'} asc={sortAsc} onClick={() => toggleSort('cpgCount')} align="right" />
                <SortTh label="Exp CpG" active={sortKey === 'expectedCpg'} asc={sortAsc} onClick={() => toggleSort('expectedCpg')} align="right" />
                <SortTh label="Obs / Exp" active={sortKey === 'obsExp'} asc={sortAsc} onClick={() => toggleSort('obsExp')} align="right" />
                <SortTh label="CpG / 100 bp" active={sortKey === 'density'} asc={sortAsc} onClick={() => toggleSort('density')} align="right" />
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Criteria</th>
                <th className="px-4 py-2.5 font-semibold min-w-[260px]">Methylation Sensitivity Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedIslands.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-5 py-8 text-center text-slate-500 dark:text-slate-400">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      No CpG islands met Gardiner-Garden &amp; Frommer (1987) thresholds on this template.
                    </div>
                    <div className="text-[11px] font-mono-tabular mt-1">
                      Required: contiguous window ≥200 bp, GC ≥50%, and Obs/Exp CpG ≥0.60. See full-template baseline row below.
                    </div>
                  </td>
                </tr>
              ) : (
                sortedIslands.map((entry) => {
                  const isSel = activeIsland?.id === entry.id;
                  const { island } = entry;
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => setSelectedId(entry.id)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 align-top"
                      style={isSel ? { backgroundColor: palette.fwdSoft } : undefined}
                    >
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100">
                        <span className="inline-flex items-center gap-1.5">
                          {isSel ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span className="font-mono-tabular" style={{ color: palette.cpg }}>
                            {entry.label}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {island.start.toLocaleString()}–{island.end.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {island.length} bp
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {island.cCount} / {island.gCount}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-100">
                            {island.gcPct.toFixed(1)}%
                          </span>
                          <div className="w-12 h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.min(100, island.gcPct)}%`, backgroundColor: palette.cpg }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {island.cpgCount}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {island.expectedCpg.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular whitespace-nowrap">
                        <span
                          className="font-semibold"
                          style={{ color: island.obsExp >= 0.65 ? palette.cpg : palette.accent }}
                        >
                          {island.obsExp.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {island.cpgDensityPer100bp.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-medium text-slate-800 dark:text-slate-100">
                          {island.passesTakaiJones ? 'GGF + T&J' : 'GGF 1987'}
                        </div>
                        <div className="text-[10.5px] font-mono-tabular text-slate-400 dark:text-slate-500">
                          {island.passesTakaiJones ? '≥500 bp stringent' : '200+ bp standard'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-slate-600 dark:text-slate-300 leading-snug">
                        {entry.summaryNote}
                      </td>
                    </tr>
                  );
                })
              )}

              {/* Full-Template Baseline Comparison Row */}
              <tr className="bg-slate-50/70 dark:bg-slate-800/40 align-top">
                <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-600 dark:text-slate-300">
                  Full Template
                </td>
                <td className="px-3 py-3 font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  1–{templateStats.length.toLocaleString()}
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {templateStats.length} bp
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {templateStats.cCount} / {templateStats.gCount}
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {templateStats.gcPct.toFixed(1)}%
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  {templateStats.cpgCount}
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {templateStats.expectedCpg.toFixed(2)}
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  {templateStats.obsExp.toFixed(2)}
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {templateStats.cpgDensityPer100bp.toFixed(2)}
                </td>
                <td className="px-3 py-3 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                  {templateStats.passesTakaiJones
                    ? 'GGF + T&J'
                    : templateStats.passesGgf
                    ? 'GGF 1987'
                    : 'Baseline'}
                </td>
                <td className="px-4 py-3 text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">
                  {templateBlockedEnzymes.length > 0
                    ? `${templateBlockedEnzymes.length} CpG-blocked RE ${templateBlockedEnzymes.length === 1 ? 'enzyme cuts' : 'enzymes cut'} template (${templateBlockedEnzymes.slice(0, 4).map((e) => e.hit.enzyme.name).join(', ')}${templateBlockedEnzymes.length > 4 ? ', …' : ''}).`
                    : 'No CpG-blocked restriction enzymes cut this template.'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Expanded Inspector for Selected Island */}
      {activeIsland && (
        <section className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {activeIsland.label} Methylation &amp; Composition Profile
              </h2>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {activeIsland.island.start}–{activeIsland.island.end} bp · {activeIsland.island.length} bp · mean {activeIsland.meanSpacingBp} bp per CpG
              </span>
            </div>
            <span className="text-xs font-mono-tabular font-semibold" style={{ color: palette.cpg }}>
              Obs {activeIsland.island.cpgCount} / Exp {activeIsland.island.expectedCpg.toFixed(2)} = {activeIsland.island.obsExp.toFixed(2)}
            </span>
          </div>

          {/* Mini SVG CpG Dinucleotide Distribution Strip */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>CpG dinucleotide distribution across {activeIsland.label}</span>
              <span className="font-mono-tabular">
                {activeIsland.island.cpgCount} CpG sites · {activeIsland.island.nonCpgC} non-CpG cytosines (convert C→T in bisulphite)
              </span>
            </div>
            <svg
              viewBox="0 0 800 38"
              className="w-full h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              role="img"
              aria-label={`CpG dinucleotide positions inside ${activeIsland.label}`}
            >
              <line x1="16" y1="20" x2="784" y2="20" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.5" />
              {activeIsland.cpgPositions.map((pos) => {
                const frac =
                  (pos - activeIsland.island.start) / Math.max(1, activeIsland.island.length - 1);
                const x = 16 + frac * 768;
                return (
                  <g key={pos}>
                    <line
                      x1={x}
                      y1="7"
                      x2={x}
                      y2="31"
                      stroke={palette.cpg}
                      strokeWidth="2"
                      strokeOpacity="0.85"
                    >
                      <title>{`CpG at ${pos} bp`}</title>
                    </line>
                  </g>
                );
              })}
              <text x="16" y="36" className="fill-slate-400 dark:fill-slate-500 text-[8.5px] font-mono">
                {activeIsland.island.start}
              </text>
              <text x="784" y="36" textAnchor="end" className="fill-slate-400 dark:fill-slate-500 text-[8.5px] font-mono">
                {activeIsland.island.end}
              </text>
            </svg>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            {/* Methylation-Sensitive Restriction Enzymes in Island */}
            <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Methylation-Sensitive Cutters in {activeIsland.label}
                </h3>
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  {activeIsland.sensitiveSites.length} matched
                </span>
              </div>
              {activeIsland.sensitiveSites.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No methylation-sensitive enzymes from the 108-enzyme catalog cut inside {activeIsland.label}.
                </p>
              ) : (
                <div className="max-h-44 overflow-auto divide-y divide-slate-200/70 dark:divide-slate-700/70 text-xs">
                  {activeIsland.sensitiveSites.map((s) => (
                    <div key={s.enzymeName} className="py-1.5 flex items-start justify-between gap-3">
                      <div>
                        <span className="font-semibold italic text-slate-900 dark:text-slate-100">
                          {s.enzymeName}
                        </span>
                        <span className="ml-1.5 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          {s.site} · pos {s.positionsInRegion.join(', ')}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-medium text-right shrink-0 ${
                          s.isBlockedByCpg
                            ? 'text-amber-700 dark:text-amber-400'
                            : s.isInsensitiveCpg
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {s.isBlockedByCpg || s.isInsensitiveCpg
                          ? s.cpgStatus
                          : s.damStatus !== 'No overlap'
                          ? s.damStatus
                          : s.dcmStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Scientific Reference & Bisulphite Assay Notes */}
            <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-lg p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                Assay &amp; Methylation Interpretation
              </h3>
              <p>
                <strong className="text-slate-800 dark:text-slate-100">Island Definitions:</strong>{' '}
                Gardiner-Garden &amp; Frommer (1987) call regions ≥200 bp with GC ≥50% and Obs/Exp ≥0.60.
                Takai &amp; Jones (2002) tighten this to ≥500 bp, GC ≥55%, and Obs/Exp ≥0.65 to exclude Alu/repeat regions.
              </p>
              <p>
                <strong className="text-slate-800 dark:text-slate-100">MSRE Digests:</strong>{' '}
                Use paired isoschizomers (such as <span className="font-mono-tabular">HapII</span> / <span className="font-mono-tabular">MspI</span> on <span className="font-mono-tabular">CCGG</span>) to distinguish 5mCpG methylation: <span className="font-mono-tabular">HapII</span> is blocked while <span className="font-mono-tabular">MspI</span> remains insensitive to internal CpG methylation.
              </p>
              <p>
                <strong className="text-slate-800 dark:text-slate-100">Bisulphite PCR (Warnecke et al. 2002):</strong>{' '}
                {activeIsland.island.nonCpgC} non-CpG cytosines inside {activeIsland.label} convert to T (unmethylated context), whereas the {activeIsland.island.cpgCount} CpG dinucleotides retain C when methylated. Place primers outside dense CpG clusters and include converted non-CpG Cs near the 3&apos; end.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function SortTh({
  label,
  active,
  asc,
  onClick,
  align = 'left',
}: {
  label: string;
  active: boolean;
  asc: boolean;
  onClick: () => void;
  align?: 'left' | 'right';
}) {
  return (
    <th className={`px-3 py-2.5 font-semibold whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ${
          active ? 'text-[var(--accent)]' : ''
        }`}
      >
        {label}
        <span className="text-[10px] opacity-70">{active ? (asc ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  );
}
