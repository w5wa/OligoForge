import { useMemo, useState } from 'react';
import type { PcrMode, PrimerPair, RestrictionEnzyme, SequenceAnalysis } from '../types/primer';
import { complementSiteChar } from '../data/restrictionEnzymes';
import { scanRestrictionSites } from '../utils/restrictionScanner';
import type { ColorPalette } from '../utils/themePalettes';

interface SequenceViewerProps {
  analysis: SequenceAnalysis;
  selectedPair: PrimerPair | null;
  mode: PcrMode;
  enzymes?: RestrictionEnzyme[];
  palette: ColorPalette;
}

export function SequenceViewer({
  analysis,
  selectedPair,
  mode,
  enzymes = [],
  palette,
}: SequenceViewerProps) {
  const [showConverted, setShowConverted] = useState(mode === 'bisulphite');
  const [showEnzymes, setShowEnzymes] = useState(true);
  const [doubleStrand, setDoubleStrand] = useState(true);

  const seq =
    mode === 'bisulphite' && showConverted && analysis.convertedSequence
      ? analysis.convertedSequence
      : analysis.cleanSequence;

  const junctionSet = new Set(analysis.junctions);
  const cpgStartSet = new Set(analysis.cpgSites);
  const convCSet = new Set(analysis.nonCpgCSites);

  // Map unique 6+ cutters onto sequence coordinates for SnapGene-style cut labels
  const cutterMap = useMemo(() => {
    const map = new Map<number, string[]>();
    if (!showEnzymes || enzymes.length === 0) return map;
    const hits = scanRestrictionSites(seq, enzymes);
    for (const h of hits) {
      if (h.count === 1 && h.enzyme.site.length >= 6) {
        const pos = h.positions[0];
        const prev = map.get(pos) ?? [];
        prev.push(h.enzyme.name);
        map.set(pos, prev);
      }
    }
    return map;
  }, [seq, enzymes, showEnzymes]);

  const rowWidth = 60;
  const rows: { start: number; text: string; comp: string }[] = [];
  for (let i = 0; i < seq.length; i += rowWidth) {
    const slice = seq.slice(i, i + rowWidth);
    const comp = slice.split('').map(complementSiteChar).join('');
    rows.push({ start: i + 1, text: slice, comp });
  }

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-slate-900 dark:text-slate-100">Double-Strand Sequence</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-mono-tabular" style={{ color: palette.fwd }}>Forward</span>
          <span className="font-mono-tabular" style={{ color: palette.rev }}>Reverse</span>
          <span className="font-mono-tabular" style={{ color: palette.enzyme }}>Unique Enzymes</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={doubleStrand}
              onChange={(e) => setDoubleStrand(e.target.checked)}
              className="rounded border-slate-300"
            />
            Double strand
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={showEnzymes}
              onChange={(e) => setShowEnzymes(e.target.checked)}
              className="rounded border-slate-300"
            />
            Enzyme labels
          </label>
          {mode === 'bisulphite' && analysis.convertedSequence && (
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-700 rounded">
              <button
                type="button"
                onClick={() => setShowConverted(true)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-sm whitespace-nowrap shrink-0 transition-colors ${
                  showConverted ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Converted (C→T)
              </button>
              <button
                type="button"
                onClick={() => setShowConverted(false)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-sm whitespace-nowrap shrink-0 transition-colors ${
                  !showConverted ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Original
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="max-h-[460px] overflow-auto px-5 py-4 font-mono-tabular text-[12px] leading-[1.45]">
        {rows.map((row) => {
          // Collect enzyme markers falling inside this row
          const rowLabels: { offset: number; names: string[] }[] = [];
          for (let off = 0; off < row.text.length; off++) {
            const p = row.start + off;
            const hit = cutterMap.get(p);
            if (hit) rowLabels.push({ offset: off, names: hit });
          }

          return (
            <div key={row.start} className="mb-5 last:mb-0">
              {/* SnapGene-style enzyme cut labels row */}
              {rowLabels.length > 0 && (
                <div className="flex items-end gap-3 mb-0.5">
                  <span className="w-12 shrink-0" />
                  <div className="relative h-4 whitespace-pre">
                    {rowLabels.map((lbl) => (
                      <span
                        key={lbl.offset}
                        className="absolute bottom-0 text-[10px] font-sans font-semibold italic whitespace-nowrap"
                        style={{
                          left: `${lbl.offset * 1.0}ch`,
                          color: palette.enzyme,
                        }}
                      >
                        {lbl.names.join(', ')}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Top Strand 5' -> 3' */}
              <div className="flex items-center gap-3">
                <span className="w-12 shrink-0 text-right text-[10.5px] text-slate-400 dark:text-slate-500 select-none">
                  5&apos; {row.start}
                </span>
                <span className="whitespace-pre text-slate-900 dark:text-slate-100">
                  {row.text.split('').map((base, off) => {
                    const pos = row.start + off;
                    const inFwd = selectedPair && pos >= selectedPair.forward.start && pos <= selectedPair.forward.end;
                    const inRev = selectedPair?.reverse && pos >= selectedPair.reverse.start && pos <= selectedPair.reverse.end;
                    const isCpg = cpgStartSet.has(pos) || cpgStartSet.has(pos - 1);
                    const isConv = mode === 'bisulphite' && showConverted && convCSet.has(pos);
                    const isJxnAfter = junctionSet.has(pos);

                    const style: React.CSSProperties = {};
                    if (inFwd) {
                      style.backgroundColor = palette.fwdSoft;
                      style.color = palette.fwd;
                      style.fontWeight = 600;
                    } else if (inRev) {
                      style.backgroundColor = palette.revSoft;
                      style.color = palette.rev;
                      style.fontWeight = 600;
                    } else if (isConv) {
                      style.color = palette.junction;
                    }

                    return (
                      <span key={pos} className="relative inline-block w-[1ch] text-center">
                        <span
                          style={style}
                          className={isCpg ? 'underline decoration-2 underline-offset-2' : undefined}
                          title={`pos ${pos} bp`}
                        >
                          {base}
                        </span>
                        {isJxnAfter && (
                          <span
                            className="absolute right-[-1px] top-0 bottom-0 w-[2px]"
                            style={{ backgroundColor: palette.junction }}
                            title={`Exon-exon junction after ${pos} bp`}
                          />
                        )}
                      </span>
                    );
                  })}
                </span>
                <span className="text-[10.5px] text-slate-400 dark:text-slate-500 select-none ml-1">
                  {row.start + row.text.length - 1}
                </span>
              </div>

              {/* Center SnapGene Tick Ruler & Bottom Complementary Strand 3' <- 5' */}
              {doubleStrand && (
                <>
                  <div className="flex items-center gap-3 leading-none my-[1px]">
                    <span className="w-12 shrink-0" />
                    <span className="whitespace-pre text-[10px] text-slate-300 dark:text-slate-600 select-none">
                      {row.text.split('').map((_, off) => {
                        const pos = row.start + off;
                        const isEnz = cutterMap.has(pos);
                        if (isEnz) {
                          return (
                            <span key={pos} className="inline-block w-[1ch] text-center font-bold" style={{ color: palette.enzyme }}>
                              |
                            </span>
                          );
                        }
                        const tick = pos % 10 === 0 ? '|' : pos % 5 === 0 ? '┼' : '─';
                        return (
                          <span key={pos} className="inline-block w-[1ch] text-center">
                            {tick}
                          </span>
                        );
                      })}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="w-12 shrink-0 text-right text-[10.5px] text-slate-400 dark:text-slate-500 select-none">
                      3&apos;
                    </span>
                    <span className="whitespace-pre text-slate-500 dark:text-slate-400">
                      {row.comp.split('').map((base, off) => {
                        const pos = row.start + off;
                        const inRev = selectedPair?.reverse && pos >= selectedPair.reverse.start && pos <= selectedPair.reverse.end;
                        const style: React.CSSProperties = inRev
                          ? { backgroundColor: palette.revSoft, color: palette.rev, fontWeight: 600 }
                          : {};
                        return (
                          <span key={pos} style={style} className="inline-block w-[1ch] text-center">
                            {base}
                          </span>
                        );
                      })}
                    </span>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
