import { useState } from 'react';
import type { StandaloneAnalysisResponse } from '../types/primer';

interface MeltCurveChartProps {
  data: StandaloneAnalysisResponse['meltCurve'];
  fwdTm: number;
  revTm?: number;
}

export function MeltCurveChart({ data, fwdTm, revTm }: MeltCurveChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 520;
  const h = 210;
  const pad = { top: 18, right: 20, bottom: 34, left: 44 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const minT = data[0]?.temp ?? 35;
  const maxT = data[data.length - 1]?.temp ?? 90;
  const xFor = (t: number) => pad.left + ((t - minT) / Math.max(1, maxT - minT)) * innerW;
  const yFor = (f: number) => pad.top + (1 - f) * innerH;

  const fwdPath = data.map((d) => `${xFor(d.temp).toFixed(1)},${yFor(d.fwdFraction).toFixed(1)}`).join(' ');
  const revPath = revTm !== undefined
    ? data.map((d) => `${xFor(d.temp).toFixed(1)},${yFor(d.revFraction ?? 0).toFixed(1)}`).join(' ')
    : null;

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="surface-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Equilibrium Melt Curve</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Two-state fraction hybridized across annealing temperature</p>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
          <span>Fwd Tm {fwdTm.toFixed(1)} °C</span>
          {revTm !== undefined && <span>Rev Tm {revTm.toFixed(1)} °C</span>}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto cursor-crosshair select-none"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rx = ((e.clientX - rect.left) / rect.width) * w;
          if (rx < pad.left || rx > w - pad.right) { setHoverIdx(null); return; }
          const t = minT + ((rx - pad.left) / innerW) * (maxT - minT);
          let best = 0;
          let diff = Infinity;
          data.forEach((d, idx) => {
            const c = Math.abs(d.temp - t);
            if (c < diff) { diff = c; best = idx; }
          });
          setHoverIdx(best);
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((yVal) => (
          <g key={yVal}>
            <line
              x1={pad.left}
              y1={yFor(yVal)}
              x2={w - pad.right}
              y2={yFor(yVal)}
              className={yVal === 0.5 ? 'stroke-slate-400 dark:stroke-slate-500' : 'stroke-slate-200 dark:stroke-slate-700'}
              strokeDasharray={yVal === 0.5 ? '4 3' : undefined}
              strokeWidth="1"
            />
            <text x={pad.left - 8} y={yFor(yVal) + 3.5} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono">
              {Math.round(yVal * 100)}%
            </text>
          </g>
        ))}

        {[40, 50, 60, 70, 80, 90].map((t) => (
          <g key={t}>
            <line x1={xFor(t)} y1={pad.top} x2={xFor(t)} y2={h - pad.bottom} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth="1" />
            <text x={xFor(t)} y={h - pad.bottom + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono">
              {t}°
            </text>
          </g>
        ))}

        {/* Curves */}
        <polyline fill="none" stroke="var(--fwd-color)" strokeWidth="2" points={fwdPath} />
        {revPath && <polyline fill="none" stroke="var(--rev-color)" strokeWidth="2" strokeDasharray="5 3" points={revPath} />}

        {/* Tm markers at 50% */}
        <circle cx={xFor(fwdTm)} cy={yFor(0.5)} r="3.5" fill="var(--fwd-color)" />
        {revTm !== undefined && <circle cx={xFor(revTm)} cy={yFor(0.5)} r="3.5" fill="var(--rev-color)" />}

        {/* Hover crosshair */}
        {hovered && (
          <g>
            <line x1={xFor(hovered.temp)} y1={pad.top} x2={xFor(hovered.temp)} y2={h - pad.bottom} className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1" strokeDasharray="2 2" />
            <circle cx={xFor(hovered.temp)} cy={yFor(hovered.fwdFraction)} r="4" fill="var(--fwd-color)" stroke="#fff" strokeWidth="1.5" />
            {hovered.revFraction !== undefined && (
              <circle cx={xFor(hovered.temp)} cy={yFor(hovered.revFraction)} r="4" fill="var(--rev-color)" stroke="#fff" strokeWidth="1.5" />
            )}
          </g>
        )}

        <text x={pad.left + innerW / 2} y={h - 4} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-sans">
          Temperature (°C)
        </text>
      </svg>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block" style={{ backgroundColor: 'var(--fwd-color)' }} /> Forward</span>
          {revTm !== undefined && (
            <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t-2 border-dashed inline-block" style={{ borderColor: 'var(--rev-color)' }} /> Reverse</span>
          )}
        </div>
        {hovered ? (
          <span className="text-slate-900 dark:text-white font-medium">
            {hovered.temp} °C · F {(hovered.fwdFraction * 100).toFixed(1)}%
            {hovered.revFraction !== undefined ? ` · R ${(hovered.revFraction * 100).toFixed(1)}%` : ''}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Move pointer over plot</span>
        )}
      </div>
    </div>
  );
}

interface SensitivityChartProps {
  title: string;
  subtitle: string;
  xLabel: string;
  points: { x: number; fwd: number; rev?: number }[];
  unit: string;
}

export function BufferSensitivityChart({ title, subtitle, xLabel, points, unit }: SensitivityChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 520;
  const h = 210;
  const pad = { top: 18, right: 20, bottom: 34, left: 44 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const vals = points.flatMap((p) => (p.rev !== undefined ? [p.fwd, p.rev] : [p.fwd]));
  const minY = Math.floor(Math.min(...vals, 40) - 2);
  const maxY = Math.ceil(Math.max(...vals, 70) + 2);
  const minX = points[0]?.x ?? 0;
  const maxX = points[points.length - 1]?.x ?? 1;

  const xFor = (x: number) => pad.left + ((x - minX) / Math.max(0.001, maxX - minX)) * innerW;
  const yFor = (y: number) => pad.top + ((maxY - y) / Math.max(1, maxY - minY)) * innerH;

  const fwdPath = points.map((p) => `${xFor(p.x).toFixed(1)},${yFor(p.fwd).toFixed(1)}`).join(' ');
  const hasRev = points.some((p) => p.rev !== undefined);
  const revPath = hasRev
    ? points.map((p) => `${xFor(p.x).toFixed(1)},${yFor(p.rev ?? p.fwd).toFixed(1)}`).join(' ')
    : null;

  const yTicks = [minY, Math.round((minY + maxY) / 2), maxY];
  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="surface-card p-5">
      <div className="mb-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto cursor-crosshair select-none"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rx = ((e.clientX - rect.left) / rect.width) * w;
          if (rx < pad.left || rx > w - pad.right) { setHoverIdx(null); return; }
          const xVal = minX + ((rx - pad.left) / innerW) * (maxX - minX);
          let best = 0;
          let diff = Infinity;
          points.forEach((p, idx) => {
            const c = Math.abs(p.x - xVal);
            if (c < diff) { diff = c; best = idx; }
          });
          setHoverIdx(best);
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {yTicks.map((y) => (
          <g key={y}>
            <line x1={pad.left} y1={yFor(y)} x2={w - pad.right} y2={yFor(y)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="1" />
            <text x={pad.left - 8} y={yFor(y) + 3.5} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono">
              {y}°
            </text>
          </g>
        ))}

        {points.filter((_, i) => i % Math.max(1, Math.floor(points.length / 5)) === 0 || i === points.length - 1).map((p) => (
          <text key={p.x} x={xFor(p.x)} y={h - pad.bottom + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono">
            {p.x}{unit}
          </text>
        ))}

        <polyline fill="none" stroke="#0891B2" strokeWidth="2" points={fwdPath} />
        {revPath && <polyline fill="none" stroke="var(--rev-color)" strokeWidth="2" strokeDasharray="5 3" points={revPath} />}

        {hovered && (
          <g>
            <line x1={xFor(hovered.x)} y1={pad.top} x2={xFor(hovered.x)} y2={h - pad.bottom} className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1" strokeDasharray="2 2" />
            <circle cx={xFor(hovered.x)} cy={yFor(hovered.fwd)} r="4" fill="#0891B2" stroke="#fff" strokeWidth="1.5" />
            {hovered.rev !== undefined && (
              <circle cx={xFor(hovered.x)} cy={yFor(hovered.rev)} r="4" fill="var(--rev-color)" stroke="#fff" strokeWidth="1.5" />
            )}
          </g>
        )}

        <text x={pad.left + innerW / 2} y={h - 4} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-sans">
          {xLabel}
        </text>
      </svg>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
        <span>von Ahsen (2001) correction</span>
        {hovered ? (
          <span className="text-slate-900 dark:text-white font-medium">
            {hovered.x}{unit} · F {hovered.fwd.toFixed(1)} °C
            {hovered.rev !== undefined ? ` · R ${hovered.rev.toFixed(1)} °C` : ''}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Move pointer over plot</span>
        )}
      </div>
    </div>
  );
}
