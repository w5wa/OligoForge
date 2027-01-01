import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import type {
  PlasmidTopology,
  PrimerPair,
  ReactionConditions,
  RestrictionEnzyme,
  SequenceAnalysis,
  UniversalPrimerMatch,
} from '../types/primer';
import {
  computeGelMigration,
  DNA_LADDERS,
  previewLigation,
  simulateDigest,
} from '../utils/molecularBiology';
import type { ColorPalette } from '../utils/themePalettes';

interface GelAndDigestTabProps {
  analysis: SequenceAnalysis;
  topology: PlasmidTopology;
  onChangeTopology: (t: PlasmidTopology) => void;
  enzymes: RestrictionEnzyme[];
  pairs: PrimerPair[];
  selectedPairId: string | null;
  reaction: ReactionConditions;
  palette: ColorPalette;
  universalMatches: UniversalPrimerMatch[];
  maxMismatches: number;
  onChangeMaxMismatches: (m: number) => void;
  showUniversalOnMap: boolean;
  onToggleUniversalOnMap: () => void;
  onSendToDimers: (fwd: string, rev: string) => void;
  preferredEnzyme1?: string | null;
}

export function GelAndDigestTab({
  analysis,
  topology,
  onChangeTopology,
  enzymes,
  pairs,
  selectedPairId,
  reaction,
  palette,
  universalMatches,
  maxMismatches,
  onChangeMaxMismatches,
  showUniversalOnMap,
  onToggleUniversalOnMap,
  onSendToDimers,
  preferredEnzyme1,
}: GelAndDigestTabProps) {
  const [enzyme1, setEnzyme1] = useState<string>(preferredEnzyme1 || 'EcoRI');
  useEffect(() => {
    if (preferredEnzyme1) setEnzyme1(preferredEnzyme1);
  }, [preferredEnzyme1]);
  const [enzyme2, setEnzyme2] = useState<string>('BamHI');
  const [agarosePct, setAgarosePct] = useState<number>(1.2);
  const [ladderId, setLadderId] = useState<string>('1kb-plus');
  const [uvMode, setUvMode] = useState<boolean>(true);
  const [insertSeq, setInsertSeq] = useState<string>('');
  const [selectedBand, setSelectedBand] = useState<{ lane: string; sizeBp: number; note: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedPair = pairs.find((p) => p.id === selectedPairId) ?? pairs[0] ?? null;

  const digest1 = useMemo(
    () => simulateDigest(analysis.cleanSequence, enzymes, enzyme1 ? [enzyme1] : [], topology),
    [analysis.cleanSequence, enzymes, enzyme1, topology]
  );

  const doubleDigest = useMemo(() => {
    const names = [enzyme1, enzyme2].filter(Boolean);
    return simulateDigest(analysis.cleanSequence, enzymes, Array.from(new Set(names)), topology);
  }, [analysis.cleanSequence, enzymes, enzyme1, enzyme2, topology]);

  const ligation = useMemo(
    () => previewLigation(analysis.length, doubleDigest.fragments, insertSeq),
    [analysis.length, doubleDigest.fragments, insertSeq]
  );

  const ladder = DNA_LADDERS[ladderId] ?? DNA_LADDERS['1kb-plus'];

  const lanes = useMemo(() => {
    const list: {
      id: string;
      label: string;
      sub: string;
      bands: { sizeBp: number; bright?: boolean; note: string; color?: string }[];
    }[] = [
      {
        id: 'ladder',
        label: 'Ladder',
        sub: ladder.label.replace(' Ladder', ''),
        bands: ladder.bands.map((b) => ({
          sizeBp: b,
          bright: ladder.brightBands.includes(b),
          note: `${ladder.label} reference band`,
        })),
      },
      {
        id: 'uncut',
        label: topology === 'circular' ? 'Uncut' : 'Template',
        sub: `${analysis.length.toLocaleString()} bp`,
        bands: [
          {
            sizeBp: analysis.length,
            bright: true,
            note: topology === 'circular' ? 'Linear-equivalent template size' : 'Full linear template',
          },
        ],
      },
    ];

    if (selectedPair) {
      list.push({
        id: 'pcr',
        label: `PCR #${selectedPair.rank}`,
        sub: `${selectedPair.productSize} bp`,
        bands: [
          {
            sizeBp: selectedPair.productSize,
            bright: true,
            note: `Fwd ${selectedPair.forward.start}–${selectedPair.forward.end}${selectedPair.reverse ? ` / Rev ${selectedPair.reverse.start}–${selectedPair.reverse.end}` : ''} · Ta ${selectedPair.optimalTa.toFixed(1)} °C`,
            color: uvMode ? '#67E8F9' : palette.accent,
          },
        ],
      });
    }

    list.push({
      id: 'single',
      label: enzyme1 || 'Single',
      sub: `${digest1.cuts.length} cut${digest1.cuts.length === 1 ? '' : 's'}`,
      bands: digest1.fragments.map((f) => ({
        sizeBp: f.sizeBp,
        bright: f.sizeBp === digest1.fragments[0]?.sizeBp,
        note: `${f.leftEnzyme} (${f.leftOverhang}) → ${f.rightEnzyme} (${f.rightOverhang})${f.wrapsOrigin ? ' · spans origin' : ''}`,
      })),
    });

    list.push({
      id: 'double',
      label: enzyme2 && enzyme2 !== enzyme1 ? `${enzyme1}+${enzyme2}` : 'Double',
      sub: `${doubleDigest.cuts.length} cut${doubleDigest.cuts.length === 1 ? '' : 's'}`,
      bands: doubleDigest.fragments.map((f) => ({
        sizeBp: f.sizeBp,
        bright: f.sizeBp === doubleDigest.fragments[0]?.sizeBp,
        note: `${f.leftEnzyme} (${f.leftOverhang}) → ${f.rightEnzyme} (${f.rightOverhang})${f.wrapsOrigin ? ' · spans origin' : ''}`,
      })),
    });

    return list;
  }, [ladder, topology, analysis.length, selectedPair, enzyme1, enzyme2, digest1, doubleDigest, uvMode, palette.accent]);

  const sortedEnzymes = useMemo(() => [...enzymes].sort((a, b) => a.name.localeCompare(b.name)), [enzymes]);

  const copySeq = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const gelBg = uvMode ? '#090D16' : '#F8FAFC';
  const gelBorder = uvMode ? '#1E293B' : '#CBD5E1';
  const gelText = uvMode ? '#E2E8F0' : '#0F172A';
  const gelMuted = uvMode ? '#64748B' : '#64748B';
  const bandDefault = uvMode ? '#E0F2FE' : '#0F172A';
  const gelW = 780;
  const gelH = 380;
  const laneAreaTop = 58;
  const laneAreaH = gelH - laneAreaTop - 22;
  const leftMargin = 62;
  const laneSpacing = (gelW - leftMargin - 28) / lanes.length;

  const totalDigestBp = doubleDigest.fragments.reduce((sum, f) => sum + f.sizeBp, 0);

  return (
    <div className="space-y-5">
      {/* Row 1: Virtual Agarose Gel + Digest Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Virtual Agarose Gel */}
        <div className="xl:col-span-7 surface-card overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Virtual Agarose Gel Simulator
              </h3>
              <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                {agarosePct.toFixed(1)}% agarose · {ladder.label} · {topology} DNA
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>%</span>
                <input
                  type="range"
                  min={0.8}
                  max={3.0}
                  step={0.1}
                  value={agarosePct}
                  onChange={(e) => setAgarosePct(Number(e.target.value))}
                  className="w-20 accent-[var(--accent)]"
                />
              </label>
              <select
                value={ladderId}
                onChange={(e) => setLadderId(e.target.value)}
                className="text-xs px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              >
                {Object.entries(DNA_LADDERS).map(([id, l]) => (
                  <option key={id} value={id}>{l.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setUvMode((v) => !v)}
                className="text-xs font-medium px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {uvMode ? 'Print View' : 'UV Darkroom'}
              </button>
            </div>
          </div>

          <div className="p-4">
            <svg
              viewBox={`0 0 ${gelW} ${gelH}`}
              className="w-full h-auto rounded-lg"
              style={{ backgroundColor: gelBg, border: `1px solid ${gelBorder}` }}
              role="img"
              aria-label="Simulated agarose gel electrophoresis"
            >
              {/* Subtle agarose grain guide lines */}
              {[0.2, 0.4, 0.6, 0.8].map((frac) => (
                <line
                  key={frac}
                  x1={leftMargin - 8}
                  y1={laneAreaTop + frac * laneAreaH}
                  x2={gelW - 18}
                  y2={laneAreaTop + frac * laneAreaH}
                  stroke={gelBorder}
                  strokeDasharray="2 4"
                  strokeOpacity="0.6"
                />
              ))}

              {/* Lane headers, wells, and DNA bands */}
              {lanes.map((lane, i) => {
                const cx = leftMargin + i * laneSpacing + laneSpacing / 2;
                const bandW = Math.min(laneSpacing * 0.62, 74);
                return (
                  <g key={lane.id}>
                    <text
                      x={cx}
                      y={22}
                      textAnchor="middle"
                      fill={gelText}
                      fontSize="11.5"
                      fontWeight="600"
                    >
                      {lane.label}
                    </text>
                    <text
                      x={cx}
                      y={36}
                      textAnchor="middle"
                      fill={gelMuted}
                      fontSize="9.5"
                      className="font-mono-tabular"
                    >
                      {lane.sub}
                    </text>
                    {/* Well */}
                    <rect
                      x={cx - bandW / 2 - 2}
                      y={laneAreaTop - 10}
                      width={bandW + 4}
                      height={7}
                      rx={1.5}
                      fill={uvMode ? '#0F172A' : '#CBD5E1'}
                      stroke={uvMode ? '#334155' : '#94A3B8'}
                      strokeWidth="0.9"
                    />
                    {/* Bands */}
                    {lane.bands.map((b, bi) => {
                      const y = laneAreaTop + computeGelMigration(b.sizeBp, agarosePct) * laneAreaH;
                      const isSel = selectedBand?.lane === lane.label && selectedBand?.sizeBp === b.sizeBp;
                      const h = b.bright ? 4.2 : 2.6;
                      const color = b.color ?? bandDefault;
                      return (
                        <g
                          key={`${lane.id}-${bi}-${b.sizeBp}`}
                          className="cursor-pointer"
                          onClick={() => setSelectedBand({ lane: lane.label, sizeBp: b.sizeBp, note: b.note })}
                        >
                          {uvMode && (
                            <rect
                              x={cx - bandW / 2 - 2}
                              y={y - h / 2 - 2}
                              width={bandW + 4}
                              height={h + 4}
                              rx={2}
                              fill={color}
                              opacity={b.bright ? 0.22 : 0.1}
                            />
                          )}
                          <rect
                            x={cx - bandW / 2}
                            y={y - h / 2}
                            width={bandW}
                            height={h}
                            rx={1.2}
                            fill={color}
                            opacity={b.bright ? 0.96 : 0.72}
                            stroke={isSel ? '#F59E0B' : 'none'}
                            strokeWidth={isSel ? 1.5 : 0}
                          />
                          {lane.id === 'ladder' && b.bright && (
                            <text
                              x={leftMargin - 12}
                              y={y}
                              textAnchor="end"
                              dominantBaseline="central"
                              fill={uvMode ? '#94A3B8' : '#475569'}
                              fontSize="9.5"
                              fontWeight="600"
                              className="font-mono-tabular"
                            >
                              {b.sizeBp >= 1000 ? `${(b.sizeBp / 1000).toFixed(b.sizeBp % 1000 === 0 ? 0 : 1)}k` : b.sizeBp}
                            </text>
                          )}
                          {lane.id !== 'ladder' && lane.bands.length <= 5 && (
                            <text
                              x={cx + bandW / 2 + 5}
                              y={y}
                              textAnchor="start"
                              dominantBaseline="central"
                              fill={uvMode ? '#94A3B8' : '#475569'}
                              fontSize="8.8"
                              className="font-mono-tabular"
                            >
                              {b.sizeBp.toLocaleString()}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}

              {/* Dye front label */}
              <text x={gelW - 14} y={gelH - 8} textAnchor="end" fill={gelMuted} fontSize="9" className="font-mono-tabular">
                + Anode (dye front)
              </text>
            </svg>

            <div className="mt-2.5 text-xs font-mono-tabular text-slate-600 dark:text-slate-300 min-h-[20px]">
              {selectedBand ? (
                <span>
                  <strong className="text-[var(--accent)]">{selectedBand.lane}</strong> · {selectedBand.sizeBp.toLocaleString()} bp · {selectedBand.note}
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Click any gel band to inspect fragment size and cut ends</span>
              )}
            </div>
          </div>
        </div>

        {/* In-Silico Restriction Digest & Cloning Preview */}
        <div className="xl:col-span-5 surface-card overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              In-Silico Digest &amp; Cloning
            </h3>
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-md">
              {(['circular', 'linear'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onChangeTopology(t)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-sm capitalize transition-colors ${
                    topology === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 space-y-4 flex-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Enzyme 1</label>
                <select
                  value={enzyme1}
                  onChange={(e) => setEnzyme1(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  {sortedEnzymes.map((e) => (
                    <option key={e.name} value={e.name}>{e.name} ({e.site})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Enzyme 2</label>
                <select
                  value={enzyme2}
                  onChange={(e) => setEnzyme2(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">(Single digest)</option>
                  {sortedEnzymes.map((e) => (
                    <option key={e.name} value={e.name}>{e.name} ({e.site})</option>
                  ))}
                </select>
              </div>
            </div>

            {doubleDigest.compatibleEnds && (
              <div className="text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                {doubleDigest.compatibleEnds}
              </div>
            )}

            <div className="max-h-44 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">#</th>
                    <th className="px-3 py-2 text-right font-semibold">Size</th>
                    <th className="px-3 py-2 text-left font-semibold">Ends</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-tabular">
                  {doubleDigest.fragments.map((f) => (
                    <tr key={f.index} className="text-slate-700 dark:text-slate-200">
                      <td className="px-3 py-1.5">{f.index}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">{f.sizeBp.toLocaleString()} bp</td>
                      <td className="px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {f.leftEnzyme} ({f.leftOverhang}) → {f.rightEnzyme} ({f.rightOverhang})
                        {f.wrapsOrigin ? ' · origin' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 flex justify-between">
              <span>{doubleDigest.cuts.length} cut site{doubleDigest.cuts.length === 1 ? '' : 's'}</span>
              <span>Sum: {totalDigestBp.toLocaleString()} / {analysis.length.toLocaleString()} bp</span>
            </div>

            {/* Optional Insert Ligation Preview */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Optional insert ligation preview (paste CDS DNA)
              </label>
              <textarea
                rows={2}
                value={insertSeq}
                onChange={(e) => setInsertSeq(e.target.value)}
                placeholder="ATGGCGGAGCGAGAAAGCGAG…"
                className="w-full px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-none"
              />
              {ligation && (
                <div className="text-[11px] font-mono-tabular space-y-1 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  <div>
                    Product: <strong>{ligation.productBp.toLocaleString()} bp</strong> ({ligation.backboneBp.toLocaleString()} vector + {ligation.insertBp.toLocaleString()} insert)
                  </div>
                  <div className={ligation.inFrameMultipleOf3 ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>
                    {ligation.inFrameMultipleOf3 ? '✓ Insert length divisible by 3 (frame-preserving)' : '▲ Insert length not divisible by 3 (check frame)'}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 break-all">{ligation.leftJunction}</div>
                  <div className="text-slate-500 dark:text-slate-400 break-all">{ligation.rightJunction}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Universal Addgene Sequencing Primer Checker */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Universal Addgene Sequencing Primers
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Scans M13F/R, T7, SP6, CMV-F, hU6-F, BGH-rev, EGFP-C &amp; EGFP-N against {analysis.name} ({reaction.monovalent_mM} mM Na⁺, {reaction.mg_mM} mM Mg²⁺)
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <label className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <span>Max mismatches</span>
              <select
                value={maxMismatches}
                onChange={(e) => onChangeMaxMismatches(Number(e.target.value))}
                className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value={0}>0 (Exact)</option>
                <option value={1}>1 mm</option>
                <option value={2}>2 mm</option>
              </select>
            </label>
            <button
              type="button"
              onClick={onToggleUniversalOnMap}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {showUniversalOnMap ? <Eye className="w-3.5 h-3.5 text-cyan-500" /> : <EyeOff className="w-3.5 h-3.5" />}
              {showUniversalOnMap ? 'Shown on Map' : 'Show on Map'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {universalMatches.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No universal sequencing primers matched within {maxMismatches} mismatch{maxMismatches === 1 ? '' : 'es'}. Load an Addgene plasmid from the library or increase mismatch tolerance.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Primer</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Sequence (5′→3′)</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Position</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Strand</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Tm</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Mismatches</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {universalMatches.map((m) => (
                  <tr key={`${m.primer.id}-${m.start}`} className="text-slate-700 dark:text-slate-200">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-white">{m.primer.name}</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{m.primer.targetNote}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[11.5px]">{m.primer.sequence}</td>
                    <td className="px-4 py-2.5 font-mono-tabular whitespace-nowrap">{m.start.toLocaleString()}–{m.end.toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-mono-tabular">{m.strand === 1 ? 'Fwd (+)' : 'Rev (−)'}</td>
                    <td className="px-4 py-2.5 text-right font-mono-tabular">{m.tm.toFixed(1)} °C</td>
                    <td className="px-4 py-2.5 text-right font-mono-tabular">
                      <span className={m.mismatches === 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400'}>
                        {m.mismatches === 0 ? 'Exact' : `${m.mismatches} mm`}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => void copySeq(m.primer.sequence, m.primer.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        {copiedId === m.primer.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        {copiedId === m.primer.id ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSendToDimers(
                            m.primer.sequence,
                            selectedPair?.reverse?.fullSeqWithOverhang ?? selectedPair?.forward.fullSeqWithOverhang ?? ''
                          )
                        }
                        className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:underline"
                      >
                        Check dimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
