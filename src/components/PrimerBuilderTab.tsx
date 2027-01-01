import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, RotateCcw, RotateCw } from 'lucide-react';
import type { ReactionConditions, RestrictionEnzyme, StandaloneAnalysisResponse } from '../types/primer';
import {
  CODON_TABLE,
  estimateOligoMwDa,
  reverseComplementDna,
  SHORT_FEATURES,
  translateDna,
} from '../utils/restrictionScanner';
import type { ColorPalette } from '../utils/themePalettes';

interface PrimerBuilderTabProps {
  enzymes: RestrictionEnzyme[];
  reaction: ReactionConditions;
  initialSeq?: string;
  onAnalyzeInDimers: (seq: string) => void;
  palette: ColorPalette;
}

export function PrimerBuilderTab({
  enzymes,
  reaction,
  initialSeq,
  onAnalyzeInDimers,
  palette,
}: PrimerBuilderTabProps) {
  const [name, setName] = useState('Custom Primer 1');
  const [description, setDescription] = useState('');
  const [history, setHistory] = useState<string[]>([initialSeq || 'CGGAATTCATG']);
  const [histIdx, setHistIdx] = useState(0);
  const [phosphorylated, setPhosphorylated] = useState(false);

  // Codon block
  const [aaIdx, setAaIdx] = useState(1); // Ala
  const [codon, setCodon] = useState('GCA');
  const [codonRC, setCodonRC] = useState(false);

  // Enzyme block
  const [enzName, setEnzName] = useState('EcoRI');
  const [addClamp, setAddClamp] = useState(true);
  const [clampLen, setClampLen] = useState(4);
  const [enzRC, setEnzRC] = useState(false);

  // Feature tag block
  const [featName, setFeatName] = useState('TEV Protease');
  const [featRC, setFeatRC] = useState(false);

  const [thermo, setThermo] = useState<StandaloneAnalysisResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const seq = history[histIdx] ?? '';
  const cleanSeq = seq.toUpperCase().replace(/[^ACGT]/g, '');

  const pushSeq = (next: string) => {
    const cleaned = next.toUpperCase().replace(/[^ACGT]/g, '');
    const sliced = history.slice(0, histIdx + 1);
    setHistory([...sliced, cleaned]);
    setHistIdx(sliced.length);
  };

  useEffect(() => {
    if (cleanSeq.length < 6) {
      setThermo(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/primers/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ forward: cleanSeq, reaction }),
        });
        if (res.ok) setThermo(await res.json());
      } catch {
        // ignore transient errors
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [cleanSeq, reaction]);

  const activeAa = CODON_TABLE[aaIdx] ?? CODON_TABLE[0];
  const activeEnz = enzymes.find((e) => e.name === enzName) ?? enzymes[0];
  const activeFeat = SHORT_FEATURES.find((f) => f.name === featName) ?? SHORT_FEATURES[0];

  const handleInsertCodon = () => {
    const add = codonRC ? reverseComplementDna(codon) : codon;
    pushSeq(cleanSeq + add);
  };

  const handleInsertEnzyme = () => {
    if (!activeEnz) return;
    const baseClamp = addClamp ? 'GCGCATCG'.slice(0, Math.max(0, Math.min(8, clampLen))) : '';
    const block = baseClamp + activeEnz.concreteSite;
    pushSeq(cleanSeq + (enzRC ? reverseComplementDna(block) : block));
  };

  const handleInsertFeature = () => {
    if (!activeFeat) return;
    const add = featRC ? reverseComplementDna(activeFeat.dnaSeq) : activeFeat.dnaSeq;
    pushSeq(cleanSeq + add);
  };

  const gcCount = (cleanSeq.match(/[GC]/g) ?? []).length;
  const gcPct = cleanSeq.length ? (gcCount / cleanSeq.length) * 100 : 0;
  const mwDa = estimateOligoMwDa(cleanSeq) + (phosphorylated && cleanSeq.length ? 80 : 0);
  const translated = translateDna(cleanSeq);

  const orderSeq = `${phosphorylated ? '/5Phos/' : ''}${cleanSeq}`;

  const copyOrder = async () => {
    await navigator.clipboard.writeText(orderSeq);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="surface-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Primer Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Description / Notes
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. N-terminal TEV-cleavable EcoRI cloning primer"
              className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Main 5' -> 3' Sequence Bar */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
            <span className="font-mono-tabular text-xs font-bold shrink-0" style={{ color: palette.fwd }}>5&apos;</span>
            <input
              type="text"
              value={cleanSeq}
              onChange={(e) => pushSeq(e.target.value)}
              placeholder="Type bases or insert codons, enzyme sites, and tags below…"
              className="flex-1 bg-transparent font-mono-tabular text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <span className="font-mono-tabular text-xs font-bold shrink-0" style={{ color: palette.rev }}>3&apos;</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4 font-mono-tabular text-slate-600 dark:text-slate-300">
              <span><strong>{cleanSeq.length}</strong>-mer</span>
              <span><strong>{gcPct.toFixed(1)}%</strong> GC</span>
              <span>MW <strong>{mwDa.toLocaleString()}</strong> Da</span>
              {thermo && (
                <span>
                  Tm <strong style={{ color: palette.accent }}>{thermo.forward.tm.toFixed(2)} °C</strong>
                </span>
              )}
              {translated && (
                <span className="text-slate-500 dark:text-slate-400">
                  aa (+1): <strong style={{ color: palette.orf }}>{translated}</strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 mr-2">
                <input
                  type="checkbox"
                  checked={phosphorylated}
                  onChange={(e) => setPhosphorylated(e.target.checked)}
                  className="rounded border-slate-300"
                />
                5&apos; Phosphorylated
              </label>
              <button
                type="button"
                onClick={() => pushSeq(reverseComplementDna(cleanSeq))}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                style={{ color: palette.accent }}
              >
                Reverse Complement
              </button>
              <button
                type="button"
                onClick={() => setHistIdx((i) => Math.max(0, i - 1))}
                disabled={histIdx === 0}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-35 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Undo"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setHistIdx((i) => Math.min(history.length - 1, i + 1))}
                disabled={histIdx >= history.length - 1}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-35 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Redo"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Three SnapGene-Style Insertion Modules */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
          {/* 1. Codon Inserter */}
          <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700 rounded-lg p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Codon</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={aaIdx}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setAaIdx(idx);
                    setCodon(CODON_TABLE[idx].codons[0]);
                  }}
                  className="h-9 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {CODON_TABLE.map((row, idx) => (
                    <option key={row.aa} value={idx}>
                      {row.name} ({row.aa})
                    </option>
                  ))}
                </select>
                <select
                  value={codon}
                  onChange={(e) => setCodon(e.target.value)}
                  className="h-9 px-2 text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {activeAa.codons.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                NCBI Standard Table 1 · Translates to {activeAa.name}
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={codonRC} onChange={(e) => setCodonRC(e.target.checked)} className="rounded border-slate-300" />
                Rev comp
              </label>
              <button
                type="button"
                onClick={handleInsertCodon}
                className="px-3 py-1.5 text-xs font-medium rounded-md text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: palette.orf }}
              >
                Insert
              </button>
            </div>
          </div>

          {/* 2. Enzyme Site Inserter */}
          <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700 rounded-lg p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Enzyme Site (108)</div>
              <div className="grid grid-cols-[1.2fr_1fr] gap-2">
                <select
                  value={enzName}
                  onChange={(e) => setEnzName(e.target.value)}
                  className="h-9 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {enzymes.map((e) => (
                    <option key={e.name} value={e.name}>{e.name}</option>
                  ))}
                </select>
                <div className="h-9 px-2 flex items-center text-[11px] font-mono-tabular bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 truncate">
                  {activeEnz?.cutDiagram}
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={addClamp} onChange={(e) => setAddClamp(e.target.checked)} className="rounded border-slate-300" />
                <span>Add</span>
                <input
                  type="number"
                  min={0}
                  max={8}
                  value={clampLen}
                  onChange={(e) => setClampLen(Math.max(0, Math.min(8, Number(e.target.value) || 0)))}
                  className="w-11 h-7 px-1.5 font-mono-tabular text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                />
                <span>upstream bases ({activeEnz?.stickyEnd})</span>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={enzRC} onChange={(e) => setEnzRC(e.target.checked)} className="rounded border-slate-300" />
                Rev comp
              </label>
              <button
                type="button"
                onClick={handleInsertEnzyme}
                className="px-3 py-1.5 text-xs font-medium rounded-md text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: palette.enzyme }}
              >
                Insert
              </button>
            </div>
          </div>

          {/* 3. Epitope Tags & Protease Sites */}
          <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700 rounded-lg p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Short Feature Sequence</div>
              <select
                value={featName}
                onChange={(e) => setFeatName(e.target.value)}
                className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                {(['Epitope & Affinity Tags', 'Protease Cleavage Sites', 'Localization & Linkers'] as const).map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {SHORT_FEATURES.filter((f) => f.category === cat).map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.name} — {f.proteinSeq}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {activeFeat && (
                <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  <div className="truncate">{activeFeat.dnaSeq}</div>
                  {activeFeat.note && <div className="font-sans text-emerald-600 dark:text-emerald-400 mt-0.5">{activeFeat.note}</div>}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={featRC} onChange={(e) => setFeatRC(e.target.checked)} className="rounded border-slate-300" />
                Rev comp
              </label>
              <button
                type="button"
                onClick={handleInsertFeature}
                className="px-3 py-1.5 text-xs font-medium rounded-md text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: palette.accent }}
              >
                Insert
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => pushSeq('')}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          >
            Clear Sequence
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyOrder}
              disabled={!cleanSeq}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied Order String' : 'Copy Order Seq'}
            </button>
            <button
              type="button"
              onClick={() => onAnalyzeInDimers(cleanSeq)}
              disabled={cleanSeq.length < 6}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg text-white disabled:opacity-40 transition-opacity hover:opacity-90"
              style={{ backgroundColor: palette.accent }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Analyze Dimers &amp; Melt Curve
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
