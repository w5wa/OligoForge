import type { DimerAlignment, HairpinResult } from '../types/primer';

interface DimerAlignmentCardProps {
  title: string;
  dimer: DimerAlignment;
  thresholdWarn?: number;
  thresholdCrit?: number;
}

export function DimerAlignmentCard({
  title,
  dimer,
  thresholdWarn = -3.5,
  thresholdCrit = -6.0,
}: DimerAlignmentCardProps) {
  const status =
    dimer.dg37 <= thresholdCrit
      ? { label: 'Critical', glyph: '×', color: 'text-rose-700 dark:text-rose-400' }
      : dimer.dg37 <= thresholdWarn
      ? { label: 'Caution', glyph: '▲', color: 'text-amber-700 dark:text-amber-400' }
      : { label: 'Nominal', glyph: '●', color: 'text-emerald-700 dark:text-emerald-400' };

  return (
    <div className="border border-slate-200/90 dark:border-slate-700/90 rounded-lg bg-slate-50/40 dark:bg-slate-800/40 p-4">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{title}</span>
        <span className={`text-[11px] font-mono-tabular font-medium ${status.color}`}>
          {status.glyph} {status.label} · ΔG {dimer.dg37.toFixed(2)} kcal/mol
        </span>
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-md px-3.5 py-2.5 overflow-x-auto">
        <pre className="font-mono-tabular text-[11px] leading-[1.4] text-slate-800 dark:text-slate-100 whitespace-pre m-0">
          {dimer.topLine}
          {'\n'}
          <span className="font-semibold" style={{ color: 'var(--accent)' }}>{dimer.bondLine}</span>
          {'\n'}
          {dimer.bottomLine}
        </pre>
      </div>
      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{dimer.description}</p>
    </div>
  );
}

interface HairpinCardProps {
  title: string;
  hairpin: HairpinResult;
}

export function HairpinCard({ title, hairpin }: HairpinCardProps) {
  const status =
    hairpin.dg37 <= -4.0
      ? { label: 'Critical', glyph: '×', color: 'text-rose-700 dark:text-rose-400' }
      : hairpin.dg37 <= -2.0
      ? { label: 'Caution', glyph: '▲', color: 'text-amber-700 dark:text-amber-400' }
      : { label: 'Nominal', glyph: '●', color: 'text-emerald-700 dark:text-emerald-400' };

  return (
    <div className="border border-slate-200/90 dark:border-slate-700/90 rounded-lg bg-slate-50/40 dark:bg-slate-800/40 p-4">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{title}</span>
        <span className={`text-[11px] font-mono-tabular font-medium ${status.color}`}>
          {status.glyph} {status.label} · ΔG {hairpin.dg37.toFixed(2)} kcal/mol
        </span>
      </div>
      {hairpin.stemLength > 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-md px-3.5 py-2.5 overflow-x-auto">
          <pre className="font-mono-tabular text-[11px] leading-[1.4] text-slate-800 dark:text-slate-100 whitespace-pre m-0">
            {`5' ... ${hairpin.stem5}--\\\n`}
            <span className="text-cyan-600 dark:text-cyan-400 font-semibold">{`       ${'|'.repeat(hairpin.stemLength)}   (${hairpin.loop})\n`}</span>
            {`3' ... ${hairpin.stem3.split('').reverse().join('')}--/`}
          </pre>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-md px-3.5 py-3 text-[11px] text-slate-500 dark:text-slate-400">
          No stem-loop secondary structure (stem ≥ 3 bp, ΔG &lt; 0) detected.
        </div>
      )}
      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
        {hairpin.stemLength > 0
          ? `Stem ${hairpin.stemLength} bp · Loop ${hairpin.loopLength} nt · Starts at nt ${hairpin.startIndex}`
          : 'Clean unfolding profile across 37 °C.'}
      </p>
    </div>
  );
}
