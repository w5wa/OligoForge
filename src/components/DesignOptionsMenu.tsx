import { useEffect, useRef, useState } from 'react';
import { ChevronDown, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { DesignParams, RestrictionEnzyme } from '../types/primer';
import { CloningOrfPanel } from './CloningOrfPanel';

type MenuSection = 'reaction' | 'bounds' | 'mode' | 'dimers';

interface DesignOptionsMenuProps {
  params: DesignParams;
  enzymes: RestrictionEnzyme[];
  naEq_mM: number;
  freeMg_mM: number;
  onChange: (next: Partial<DesignParams>) => void;
  onChangeReaction: (next: Partial<DesignParams['reaction']>) => void;
  onResetDefaults: () => void;
  onApply: () => void;
  loading: boolean;
}

export function DesignOptionsMenu({
  params,
  enzymes,
  naEq_mM,
  freeMg_mM,
  onChange,
  onChangeReaction,
  onResetDefaults,
  onApply,
  loading,
}: DesignOptionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<MenuSection>('bounds');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  const sections: { id: MenuSection; label: string; hint: string }[] = [
    { id: 'bounds', label: 'Primer & Amplicon', hint: `${params.minLength}–${params.maxLength} nt · ${params.minTm}–${params.maxTm} °C` },
    { id: 'reaction', label: 'Reaction Buffer', hint: `Na⁺ eq ${naEq_mM.toFixed(0)} mM · Mg²⁺ ${params.reaction.mg_mM}` },
    {
      id: 'mode',
      label:
        params.mode === 'standard'
          ? 'Cloning & ORF'
          : params.mode === 'realtime'
          ? 'Exon Junctions'
          : params.mode === 'bisulphite'
          ? 'Bisulphite Rules'
          : 'Sequencing Walk',
      hint:
        params.mode === 'standard'
          ? params.fwdOverhang || params.revOverhang
            ? `${params.fwdOverhang || '—'} / ${params.revOverhang || '—'}`
            : 'No overhangs'
          : params.mode === 'realtime'
          ? params.requireSpanJunction
            ? 'Span required'
            : 'Flanking allowed'
          : params.mode === 'bisulphite'
          ? `${params.bisulphiteStrand === 'sense' ? 'C→T' : 'G→A'} · ≤${params.maxCpgInPrimer} CpG`
          : `${params.seqSpacing} bp step`,
    },
    { id: 'dimers', label: 'Dimer & Hairpin', hint: `3' ≥ ${params.maxExtensibleDimerDg} kcal/mol` },
  ];

  const handleApply = () => {
    setOpen(false);
    onApply();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex items-center gap-2 h-9 px-3.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          open
            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-sm'
            : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        Design Options
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Primer design options"
          className="fixed inset-x-4 top-28 sm:inset-x-auto sm:absolute sm:top-full sm:left-0 sm:mt-2 z-50 sm:w-[780px] max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.28)] overflow-hidden"
        >
          {/* Menu Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Design Options</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                Free Mg²⁺ {freeMg_mM.toFixed(2)} mM · Effective Na⁺ eq {naEq_mM.toFixed(1)} mM · SantaLucia (1998)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 rounded-md transition-colors"
              aria-label="Close options menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Two-pane Menu Body */}
          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] min-h-[310px]">
            {/* Left Category Rail */}
            <div className="p-2 border-b sm:border-b-0 sm:border-r border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60 flex sm:flex-col gap-1 overflow-x-auto">
              {sections.map((s) => {
                const active = section === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSection(s.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors shrink-0 sm:shrink ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-[0_1px_2px_rgba(15,23,42,0.06)] border border-slate-200/80 dark:border-slate-700'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <div className="text-xs font-semibold whitespace-nowrap">{s.label}</div>
                    <div className="text-[10px] font-mono-tabular text-slate-400 dark:text-slate-500 mt-0.5 truncate">{s.hint}</div>
                  </button>
                );
              })}
            </div>

            {/* Right Parameter Form */}
            <div className="p-5 space-y-4">
              {section === 'bounds' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <PairField
                      label="Primer Length (nt)"
                      minVal={params.minLength}
                      maxVal={params.maxLength}
                      step={1}
                      onMin={(v) => onChange({ minLength: v })}
                      onMax={(v) => onChange({ maxLength: v })}
                    />
                    <PairField
                      label="Melting Temp Tm (°C)"
                      minVal={params.minTm}
                      maxVal={params.maxTm}
                      step={0.5}
                      onMin={(v) => onChange({ minTm: v })}
                      onMax={(v) => onChange({ maxTm: v })}
                    />
                    <PairField
                      label="GC Content (%)"
                      minVal={params.minGc}
                      maxVal={params.maxGc}
                      step={1}
                      onMin={(v) => onChange({ minGc: v })}
                      onMax={(v) => onChange({ maxGc: v })}
                    />
                    {params.mode !== 'sequencing' && (
                      <PairField
                        label="Amplicon Size (bp)"
                        minVal={params.minAmplicon}
                        maxVal={params.maxAmplicon}
                        step={10}
                        onMin={(v) => onChange({ minAmplicon: v })}
                        onMax={(v) => onChange({ maxAmplicon: v })}
                      />
                    )}
                  </div>

                  {params.mode !== 'sequencing' && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <NumField
                        label="Max ΔTm (°C)"
                        value={params.maxDeltaTm}
                        step={0.5}
                        min={0.5}
                        max={10}
                        onChange={(v) => onChange({ maxDeltaTm: v })}
                      />
                      <NumField
                        label="Max Poly-X Run"
                        value={params.maxPolyX}
                        step={1}
                        min={2}
                        max={8}
                        onChange={(v) => onChange({ maxPolyX: v })}
                      />
                      <NumField
                        label="Max Results"
                        value={params.maxResults}
                        step={5}
                        min={5}
                        max={50}
                        onChange={(v) => onChange({ maxResults: v })}
                      />
                    </div>
                  )}

                  {params.mode !== 'bisulphite' && (
                    <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 pt-2">
                      <input
                        type="checkbox"
                        checked={params.requireGcClamp3Prime}
                        onChange={(e) => onChange({ requireGcClamp3Prime: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                      />
                      Require 3&apos; GC clamp (terminal G or C nucleotide)
                    </label>
                  )}
                </>
              )}

              {section === 'reaction' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ionic adjustments follow the empirical von Ahsen et al. (2001) equation for PCR buffers.
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <NumField
                      label="Monovalent Na⁺ / K⁺ (mM)"
                      value={params.reaction.monovalent_mM}
                      step={5}
                      min={0}
                      max={500}
                      onChange={(v) => onChangeReaction({ monovalent_mM: v })}
                    />
                    <NumField
                      label="Total Mg²⁺ (mM)"
                      value={params.reaction.mg_mM}
                      step={0.1}
                      min={0}
                      max={10}
                      onChange={(v) => onChangeReaction({ mg_mM: v })}
                    />
                    <NumField
                      label="Total dNTPs (mM)"
                      value={params.reaction.dntp_mM}
                      step={0.05}
                      min={0}
                      max={5}
                      onChange={(v) => onChangeReaction({ dntp_mM: v })}
                    />
                    <NumField
                      label="Primer Conc. (nM)"
                      value={params.reaction.primer_nM}
                      step={25}
                      min={10}
                      max={2000}
                      onChange={(v) => onChangeReaction({ primer_nM: v })}
                    />
                  </div>
                  <div className="pt-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">DMSO Cosolvent (%)</label>
                      <span className="text-xs font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {params.reaction.dmso_pct.toFixed(1)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={0.5}
                      value={params.reaction.dmso_pct}
                      onChange={(e) => onChangeReaction({ dmso_pct: Number(e.target.value) })}
                      className="w-full accent-[var(--accent)]"
                    />
                    <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400 mt-1">
                      <span>0%</span>
                      <span>−{(params.reaction.dmso_pct * 0.75).toFixed(2)} °C Tm shift</span>
                      <span>12%</span>
                    </div>
                  </div>
                </div>
              )}

              {section === 'mode' && (
                <div className="space-y-4">
                  {params.mode === 'standard' && (
                    <CloningOrfPanel
                      enzymes={enzymes}
                      fwdOverhang={params.fwdOverhang ?? ''}
                      revOverhang={params.revOverhang ?? ''}
                      keepInFrame={params.keepInFrame}
                      onChange={onChange}
                    />
                  )}

                  {params.mode === 'realtime' && (
                    <>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Specify exon-exon junctions manually or paste genomic DNA in Edit Sequence for automatic alignment.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                            Manual Junctions (bp)
                          </label>
                          <input
                            type="text"
                            placeholder="Auto from gDNA"
                            value={params.junctions.join(', ')}
                            onChange={(e) => {
                              const nums = e.target.value
                                .split(/[,\s]+/)
                                .map(Number)
                                .filter((n) => Number.isFinite(n) && n > 0);
                              onChange({ junctions: nums });
                            }}
                            className="w-full h-9 px-3 text-xs font-mono-tabular bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800"
                          />
                        </div>
                        <NumField
                          label="Min Flank Per Exon (nt)"
                          value={params.minFlankEachSide}
                          step={1}
                          min={2}
                          max={10}
                          onChange={(v) => onChange({ minFlankEachSide: v })}
                        />
                      </div>
                      <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={params.requireSpanJunction}
                          onChange={(e) => onChange({ requireSpanJunction: e.target.checked })}
                          className="w-4 h-4 rounded border-slate-300 text-[#2563EB]"
                        />
                        Require at least one primer to span an intron-exon junction
                      </label>
                    </>
                  )}

                  {params.mode === 'bisulphite' && (
                    <>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Follows Warnecke et al. (2002) guidelines for unbiased amplification of bisulphite-converted DNA.
                      </p>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">Target Strand</label>
                          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                            {(['sense', 'antisense'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => onChange({ bisulphiteStrand: st })}
                                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                                  params.bisulphiteStrand === st
                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {st === 'sense' ? 'Sense C→T' : 'Anti G→A'}
                              </button>
                            ))}
                          </div>
                        </div>
                        <NumField
                          label="Max CpGs Inside Primer"
                          value={params.maxCpgInPrimer}
                          step={1}
                          min={0}
                          max={3}
                          onChange={(v) => onChange({ maxCpgInPrimer: v })}
                        />
                      </div>
                      <div className="space-y-2.5 pt-1">
                        <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={params.requireConverted3Prime}
                            onChange={(e) => onChange({ requireConverted3Prime: e.target.checked })}
                            className="w-4 h-4 rounded border-slate-300 text-[#2563EB]"
                          />
                          Require converted non-CpG cytosine near 3&apos; end
                        </label>
                        <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={params.excludeRepeats}
                            onChange={(e) => onChange({ excludeRepeats: e.target.checked })}
                            className="w-4 h-4 rounded border-slate-300 text-[#2563EB]"
                          />
                          Exclude AT and long homopolymer repeats
                        </label>
                      </div>
                    </>
                  )}

                  {params.mode === 'sequencing' && (
                    <>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Generates evenly spaced Sanger walking primers across the full template.
                      </p>
                      <NumField
                        label="Read Spacing (bp)"
                        value={params.seqSpacing}
                        step={50}
                        min={150}
                        max={1000}
                        onChange={(v) => onChange({ seqSpacing: v })}
                      />
                      <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 pt-1">
                        <input
                          type="checkbox"
                          checked={params.seqBidirectional}
                          onChange={(e) => onChange({ seqBidirectional: e.target.checked })}
                          className="w-4 h-4 rounded border-slate-300 text-[#2563EB]"
                        />
                        Include reverse-strand coverage reads
                      </label>
                    </>
                  )}
                </div>
              )}

              {section === 'dimers' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Reject candidates forming stable duplexes or stem-loops more negative than the cutoffs below.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <NumField
                      label="3'-Extensible ΔG"
                      value={params.maxExtensibleDimerDg}
                      step={0.5}
                      min={-20}
                      max={-1}
                      onChange={(v) => onChange({ maxExtensibleDimerDg: v })}
                    />
                    <NumField
                      label="Most-Stable ΔG"
                      value={params.maxAnyDimerDg}
                      step={0.5}
                      min={-25}
                      max={-2}
                      onChange={(v) => onChange({ maxAnyDimerDg: v })}
                    />
                    <NumField
                      label="Hairpin ΔG"
                      value={params.maxHairpinDg}
                      step={0.5}
                      min={-15}
                      max={-1}
                      onChange={(v) => onChange({ maxHairpinDg: v })}
                    />
                  </div>
                  <p className="text-[11px] font-mono-tabular text-slate-400">
                    All free-energy cutoffs evaluated at 37 °C (kcal/mol).
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Menu Footer */}
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60">
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Mode Defaults
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={loading}
                className="px-4 py-2 text-xs font-medium bg-[var(--accent)] hover:opacity-90 disabled:opacity-40 text-white rounded-lg shadow-xs transition-opacity"
              >
                {loading ? 'Designing…' : 'Apply & Find Primers'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NumField({
  label,
  value,
  step,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5 truncate">{label}</label>
      <input
        type="number"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full h-9 px-2.5 text-xs font-mono-tabular bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800 transition-colors"
      />
    </div>
  );
}

function PairField({
  label,
  minVal,
  maxVal,
  step,
  onMin,
  onMax,
}: {
  label: string;
  minVal: number;
  maxVal: number;
  step: number;
  onMin: (v: number) => void;
  onMax: (v: number) => void;
}) {
  return (
    <div>
      <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">{label}</span>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <input
          type="number"
          value={minVal}
          step={step}
          aria-label={`${label} minimum`}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onMin(n);
          }}
          className="w-full h-9 px-2.5 text-xs font-mono-tabular bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800"
        />
        <span className="text-[11px] text-slate-400 dark:text-slate-500">–</span>
        <input
          type="number"
          value={maxVal}
          step={step}
          aria-label={`${label} maximum`}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onMax(n);
          }}
          className="w-full h-9 px-2.5 text-xs font-mono-tabular bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800"
        />
      </div>
    </div>
  );
}
