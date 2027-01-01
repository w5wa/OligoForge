import { useEffect, useState } from 'react';
import type { ReactionConditions, StandaloneAnalysisResponse } from '../types/primer';
import { DimerAlignmentCard, HairpinCard } from './DimerAlignmentCard';
import { BufferSensitivityChart, MeltCurveChart } from './ThermoCharts';

interface DimersViewProps {
  initialFwd: string;
  initialRev: string;
  reaction: ReactionConditions;
  onChangeReaction: (next: Partial<ReactionConditions>) => void;
}

export function DimersView({ initialFwd, initialRev, reaction, onChangeReaction }: DimersViewProps) {
  const [fwd, setFwd] = useState(initialFwd || 'CGGGATCCATGGAGGAGCCGCAGTCAG');
  const [rev, setRev] = useState(initialRev || 'CAGCTGCCCTGGTAGGTTTTC');
  const [data, setData] = useState<StandaloneAnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialFwd) setFwd(initialFwd);
    if (initialRev) setRev(initialRev);
  }, [initialFwd, initialRev]);

  const runAnalysis = async () => {
    const cleanF = fwd.replace(/[^a-zA-Z]/g, '');
    if (cleanF.length < 6) {
      setError('Enter a forward primer of at least 6 nucleotides.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/primers/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forward: fwd, reverse: rev, reaction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Analysis failed');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze primers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void runAnalysis();
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fwd, rev, reaction.monovalent_mM, reaction.mg_mM, reaction.dntp_mM, reaction.primer_nM, reaction.dmso_pct]);

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Primer-Dimer &amp; Thermodynamic Analyzer
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compare SantaLucia (1998) nearest-neighbor Tm with von Ahsen (2001) ionic corrections, 3&apos;-extensible dimers, and melt behavior.
          </p>
        </div>
        {data && (
          <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
            Free Mg²⁺ {data.freeMg_mM.toFixed(2)} mM · Na⁺ eq {data.naEq_mM.toFixed(1)} mM · {data.elapsedMs.toFixed(1)} ms
          </div>
        )}
      </div>

      {/* Input Row */}
      <div className="surface-card p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="dimer-fwd" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Forward Primer (5&apos;→3&apos;)
            </label>
            <input
              id="dimer-fwd"
              type="text"
              value={fwd}
              onChange={(e) => setFwd(e.target.value.toUpperCase())}
              className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800"
              placeholder="e.g. ATGGAGGAGCCGCAGTCAGATC"
            />
          </div>
          <div>
            <label htmlFor="dimer-rev" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Reverse Primer (5&apos;→3&apos;)
            </label>
            <input
              id="dimer-rev"
              type="text"
              value={rev}
              onChange={(e) => setRev(e.target.value.toUpperCase())}
              className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-slate-800"
              placeholder="Optional reverse primer"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <InlineCond label="Na⁺/K⁺ (mM)" value={reaction.monovalent_mM} step={5} onChange={(v) => onChangeReaction({ monovalent_mM: v })} />
          <InlineCond label="Mg²⁺ (mM)" value={reaction.mg_mM} step={0.1} onChange={(v) => onChangeReaction({ mg_mM: v })} />
          <InlineCond label="dNTPs (mM)" value={reaction.dntp_mM} step={0.05} onChange={(v) => onChangeReaction({ dntp_mM: v })} />
          <InlineCond label="Primer (nM)" value={reaction.primer_nM} step={25} onChange={(v) => onChangeReaction({ primer_nM: v })} />
          <InlineCond label="DMSO (%)" value={reaction.dmso_pct} step={0.5} onChange={(v) => onChangeReaction({ dmso_pct: v })} />
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-md">
          {error}
        </div>
      )}

      {data && !loading && (
        <>
          {/* Thermodynamic Comparison Table */}
          <div className="surface-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Oligo</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Len</th>
                  <th className="px-3 py-2.5 font-semibold text-right">GC%</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Tm (SantaLucia)</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Tm (Basic GC)</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Tm (Wallace)</th>
                  <th className="px-3 py-2.5 font-semibold text-right">ΔH (kcal/mol)</th>
                  <th className="px-3 py-2.5 font-semibold text-right">ΔS (cal/mol·K)</th>
                  <th className="px-3 py-2.5 font-semibold text-right">ΔG°37</th>
                  <th className="px-3 py-2.5 font-semibold text-right">3&apos; End ΔG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-tabular text-slate-800 dark:text-slate-200">
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">Forward</td>
                  <td className="px-3 py-2.5 text-right">{data.forward.length}</td>
                  <td className="px-3 py-2.5 text-right">{data.forward.gcPct.toFixed(1)}%</td>
                  <td className="px-3 py-2.5 text-right font-semibold" style={{ color: 'var(--fwd-color)' }}>{data.forward.tm.toFixed(2)} °C</td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">{data.forward.tmBasic.toFixed(1)} °C</td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">{data.forward.tmWallace.toFixed(1)} °C</td>
                  <td className="px-3 py-2.5 text-right">{data.forward.dH.toFixed(2)}</td>
                  <td className="px-3 py-2.5 text-right">{data.forward.dS.toFixed(2)}</td>
                  <td className="px-3 py-2.5 text-right">{data.forward.dG37.toFixed(2)}</td>
                  <td className="px-3 py-2.5 text-right">{data.forward.endStabilityDg.toFixed(2)}</td>
                </tr>
                {data.reverse && (
                  <tr>
                    <td className="px-4 py-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">Reverse</td>
                    <td className="px-3 py-2.5 text-right">{data.reverse.length}</td>
                    <td className="px-3 py-2.5 text-right">{data.reverse.gcPct.toFixed(1)}%</td>
                    <td className="px-3 py-2.5 text-right font-semibold" style={{ color: 'var(--rev-color)' }}>{data.reverse.tm.toFixed(2)} °C</td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">{data.reverse.tmBasic.toFixed(1)} °C</td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">{data.reverse.tmWallace.toFixed(1)} °C</td>
                    <td className="px-3 py-2.5 text-right">{data.reverse.dH.toFixed(2)}</td>
                    <td className="px-3 py-2.5 text-right">{data.reverse.dS.toFixed(2)}</td>
                    <td className="px-3 py-2.5 text-right">{data.reverse.dG37.toFixed(2)}</td>
                    <td className="px-3 py-2.5 text-right">{data.reverse.endStabilityDg.toFixed(2)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pairwise Alignments Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <DimerAlignmentCard
              title="Forward Self-Dimer (3'-Extensible)"
              dimer={data.forward.selfDimer3Prime}
            />
            <DimerAlignmentCard
              title="Forward Self-Dimer (Most Stable)"
              dimer={data.forward.selfDimerAny}
              thresholdWarn={-5.0}
              thresholdCrit={-8.0}
            />
            {data.reverse && (
              <>
                <DimerAlignmentCard
                  title="Reverse Self-Dimer (3'-Extensible)"
                  dimer={data.reverse.selfDimer3Prime}
                />
                <DimerAlignmentCard
                  title="Reverse Self-Dimer (Most Stable)"
                  dimer={data.reverse.selfDimerAny}
                  thresholdWarn={-5.0}
                  thresholdCrit={-8.0}
                />
              </>
            )}
            {data.crossDimer3Prime && data.crossDimerAny && (
              <>
                <DimerAlignmentCard
                  title="Cross-Dimer F×R (3'-Extensible)"
                  dimer={data.crossDimer3Prime}
                />
                <DimerAlignmentCard
                  title="Cross-Dimer F×R (Most Stable)"
                  dimer={data.crossDimerAny}
                  thresholdWarn={-5.0}
                  thresholdCrit={-8.0}
                />
              </>
            )}
            <HairpinCard title="Forward Hairpin Stem-Loop" hairpin={data.forward.hairpin} />
            {data.reverse && <HairpinCard title="Reverse Hairpin Stem-Loop" hairpin={data.reverse.hairpin} />}
          </div>

          {/* Interactive Thermodynamic Plots */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <MeltCurveChart
              data={data.meltCurve}
              fwdTm={data.forward.tm}
              revTm={data.reverse?.tm}
            />
            <BufferSensitivityChart
              title="Mg²⁺ Sensitivity"
              subtitle="Effect of total Mg²⁺ on primer Tm"
              xLabel="[Mg²⁺] (mM)"
              unit=""
              points={data.mgSensitivity.map((p) => ({ x: p.mg, fwd: p.fwdTm, rev: p.revTm }))}
            />
            <BufferSensitivityChart
              title="DMSO Sensitivity"
              subtitle="Linear cosolvent Tm depression (−0.75 °C/%)"
              xLabel="DMSO (% v/v)"
              unit="%"
              points={data.dmsoSensitivity.map((p) => ({ x: p.dmso, fwd: p.fwdTm, rev: p.revTm }))}
            />
          </div>
        </>
      )}
    </div>
  );
}

function InlineCond({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">{label}</label>
      <input
        type="number"
        value={value}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full h-8 px-2 text-xs font-mono-tabular bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
      />
    </div>
  );
}
