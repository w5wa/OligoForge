import { useMemo, useState } from 'react';
import type {
  PlasmidFeature,
  PlasmidFeatureType,
  PrimerPair,
  RestrictionEnzyme,
  SequenceAnalysis,
  UniversalPrimerMatch,
} from '../types/primer';
import { scanRestrictionSites } from '../utils/restrictionScanner';
import type { ColorPalette } from '../utils/themePalettes';

interface CircularPlasmidMapProps {
  analysis: SequenceAnalysis;
  plasmidName?: string;
  features: PlasmidFeature[];
  pairs: PrimerPair[];
  selectedPairId: string | null;
  onSelectPair: (id: string) => void;
  enzymes: RestrictionEnzyme[];
  palette: ColorPalette;
  universalMatches?: UniversalPrimerMatch[];
  showUniversalOnMap?: boolean;
  onPickEnzymeForDigest?: (enzymeName: string) => void;
}

const FEATURE_COLORS: Record<PlasmidFeatureType, string> = {
  promoter: '#F59E0B',
  cds: '#10B981',
  reporter: '#22C55E',
  resistance: '#F43F5E',
  origin: '#3B82F6',
  grna: '#14B8A6',
  terminator: '#8B5CF6',
  mcs: '#EC4899',
  ltr: '#64748B',
};

const FEATURE_LABELS: Record<PlasmidFeatureType, string> = {
  promoter: 'Promoter',
  cds: 'CDS / Gene',
  reporter: 'Reporter',
  resistance: 'Resistance',
  origin: 'Origin',
  grna: 'gRNA',
  terminator: 'Terminator / pA',
  mcs: 'MCS',
  ltr: 'LTR / ITR',
};

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function describeArcBand(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number,
  strand: 1 | -1
): string {
  let span = endDeg - startDeg;
  if (span <= 0) span += 360;
  if (span >= 359.5) span = 359.5;
  const arrowDeg = Math.min(span * 0.25, 5.5);
  const large = span > 180 ? 1 : 0;
  const rMid = (rInner + rOuter) / 2;

  if (strand === 1) {
    const bodyEnd = startDeg + span - arrowDeg;
    const [x1, y1] = polar(cx, cy, rOuter, startDeg);
    const [x2, y2] = polar(cx, cy, rOuter, bodyEnd);
    const [xt, yt] = polar(cx, cy, rMid, startDeg + span);
    const [x3, y3] = polar(cx, cy, rInner, bodyEnd);
    const [x4, y4] = polar(cx, cy, rInner, startDeg);
    const bodyLarge = bodyEnd - startDeg > 180 ? 1 : 0;
    return [
      `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      `A ${rOuter} ${rOuter} 0 ${bodyLarge} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      `L ${xt.toFixed(2)} ${yt.toFixed(2)}`,
      `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
      `A ${rInner} ${rInner} 0 ${bodyLarge} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
      'Z',
    ].join(' ');
  } else {
    const bodyStart = startDeg + arrowDeg;
    const [xt, yt] = polar(cx, cy, rMid, startDeg);
    const [x1, y1] = polar(cx, cy, rOuter, bodyStart);
    const [x2, y2] = polar(cx, cy, rOuter, startDeg + span);
    const [x3, y3] = polar(cx, cy, rInner, startDeg + span);
    const [x4, y4] = polar(cx, cy, rInner, bodyStart);
    const bodyLarge = startDeg + span - bodyStart > 180 ? 1 : 0;
    return [
      `M ${xt.toFixed(2)} ${yt.toFixed(2)}`,
      `L ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      `A ${rOuter} ${rOuter} 0 ${bodyLarge} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
      `A ${rInner} ${rInner} 0 ${bodyLarge} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
      'Z',
    ].join(' ');
  }
}

export function CircularPlasmidMap({
  analysis,
  plasmidName,
  features,
  pairs,
  selectedPairId,
  onSelectPair,
  enzymes,
  palette,
  universalMatches = [],
  showUniversalOnMap = true,
  onPickEnzymeForDigest,
}: CircularPlasmidMapProps) {
  const [showEnzymes, setShowEnzymes] = useState(true);
  const [hovered, setHovered] = useState<{ title: string; detail: string; color: string } | null>(null);

  const len = Math.max(1, analysis.length);
  const cx = 340;
  const cy = 270;
  const rBackbone = 148;
  const rFeatOuter = 164;
  const rFeatInner = 140;
  const rPrimer = 122;
  const rUniv = 104;

  const toDeg = (pos: number) => ((pos - 1) / len) * 360;

  // Fallback to detected ORFs / CpG islands when no plasmid annotations are attached
  const effectiveFeatures = useMemo<PlasmidFeature[]>(() => {
    if (features.length > 0) return features;
    const derived: PlasmidFeature[] = [];
    analysis.orfs.slice(0, 4).forEach((o, i) => {
      derived.push({
        name: `ORF ${i + 1} (${o.lengthAa} aa)`,
        type: 'cds',
        start: o.start,
        end: o.end,
        strand: o.frame > 0 ? 1 : -1,
      });
    });
    analysis.cpgIslands.slice(0, 2).forEach((c, i) => {
      derived.push({
        name: `CpG Island ${i + 1}`,
        type: 'promoter',
        start: c.start,
        end: c.end,
        strand: 1,
      });
    });
    return derived;
  }, [features, analysis.orfs, analysis.cpgIslands]);

  const uniqueCutters = useMemo(() => {
    if (!showEnzymes || !enzymes.length) return [];
    const hits = scanRestrictionSites(analysis.cleanSequence, enzymes);
    return hits
      .filter((h) => h.count === 1 && h.enzyme.site.length >= 6)
      .sort((a, b) => a.positions[0] - b.positions[0])
      .slice(0, 14)
      .map((h) => ({
        name: h.enzyme.name,
        pos: h.positions[0],
        angle: toDeg(h.positions[0]),
        overhang: h.enzyme.stickyEnd,
      }));
  }, [showEnzymes, enzymes, analysis.cleanSequence, len]);

  const tickCount = 8;
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const pos = Math.max(1, Math.round((i / tickCount) * len) || 1);
    return { pos, angle: (i / tickCount) * 360 };
  });

  const selectedPair = pairs.find((p) => p.id === selectedPairId) ?? pairs[0] ?? null;
  const strokeMain = palette.isDark ? '#334155' : '#94A3B8';
  const textMain = palette.isDark ? '#F1F5F9' : '#0F172A';
  const textMuted = palette.isDark ? '#94A3B8' : '#64748B';

  const usedTypes = Array.from(new Set(effectiveFeatures.map((f) => f.type)));

  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
          {usedTypes.map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: FEATURE_COLORS[t] }} />
              {FEATURE_LABELS[t]}
            </span>
          ))}
          {selectedPair && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: palette.fwd }} />
              PCR pair #{selectedPair.rank}
            </span>
          )}
          {showUniversalOnMap && universalMatches.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 rounded-full bg-cyan-500" />
              Universal seq ({universalMatches.length})
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowEnzymes((v) => !v)}
          className="text-xs font-medium px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          {showEnzymes ? 'Hide Cutters' : 'Show Unique Cutters'}
        </button>
      </div>

      <div className="relative flex flex-col items-center">
        <svg
          viewBox="0 0 680 540"
          className="w-full max-w-[740px] h-auto select-none"
          role="img"
          aria-label={`Circular plasmid map of ${plasmidName || analysis.name}`}
        >
          {/* Outer coordinate ring */}
          <circle cx={cx} cy={cy} r={rBackbone} fill="none" stroke={strokeMain} strokeWidth="2.5" />
          <circle cx={cx} cy={cy} r={rBackbone + 7} fill="none" stroke={strokeMain} strokeOpacity="0.35" strokeWidth="1" />

          {/* Calibration ticks */}
          {ticks.map((t) => {
            const [x1, y1] = polar(cx, cy, rBackbone - 3, t.angle);
            const [x2, y2] = polar(cx, cy, rBackbone + 3, t.angle);
            const [xl, yl] = polar(cx, cy, rBackbone - 18, t.angle);
            return (
              <g key={t.angle}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={textMuted} strokeWidth="1.2" />
                <text
                  x={xl}
                  y={yl}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={textMuted}
                  fontSize="9.5"
                  className="font-mono-tabular"
                >
                  {t.pos}
                </text>
              </g>
            );
          })}

          {/* Unique 6+ cutter radial labels */}
          {uniqueCutters.map((cut, i) => {
            const [x1, y1] = polar(cx, cy, rFeatOuter + 2, cut.angle);
            const stagger = i % 2 === 0 ? 28 : 48;
            const [x2, y2] = polar(cx, cy, rFeatOuter + stagger, cut.angle);
            const isRight = Math.sin(((cut.angle - 90 + 90) * Math.PI) / 180) >= 0;
            const rightSide = ((cut.angle % 360) + 360) % 360 <= 180;
            const lx = x2 + (rightSide ? 10 : -10);
            void isRight;
            return (
              <g
                key={`${cut.name}-${cut.pos}`}
                className="cursor-pointer group"
                onClick={() => onPickEnzymeForDigest?.(cut.name)}
                onMouseEnter={() =>
                  setHovered({
                    title: `${cut.name} (unique cutter)`,
                    detail: `Cut pos ${cut.pos.toLocaleString()} bp · Sticky end: ${cut.overhang} · Click to open Digest`,
                    color: palette.enzyme,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={palette.enzyme} strokeWidth="1" strokeOpacity="0.65" />
                <line x1={x2} y1={y2} x2={lx} y2={y2} stroke={palette.enzyme} strokeWidth="1" strokeOpacity="0.5" />
                <text
                  x={lx + (rightSide ? 3 : -3)}
                  y={y2}
                  textAnchor={rightSide ? 'start' : 'end'}
                  dominantBaseline="central"
                  fill={palette.enzyme}
                  fontSize="10.5"
                  fontWeight="600"
                  className="font-mono-tabular group-hover:underline"
                >
                  {cut.name} ({cut.pos})
                </text>
              </g>
            );
          })}

          {/* Feature arcs */}
          {effectiveFeatures.map((feat, idx) => {
            const color = FEATURE_COLORS[feat.type] ?? '#64748B';
            const sDeg = toDeg(feat.start);
            const eDeg = toDeg(Math.max(feat.end, feat.start + Math.ceil(len * 0.012)));
            const d = describeArcBand(cx, cy, rFeatInner, rFeatOuter, sDeg, eDeg, feat.strand);
            const midDeg = sDeg + ((eDeg - sDeg + 360) % 360) / 2;
            const [lx, ly] = polar(cx, cy, rFeatOuter + 14, midDeg);
            const showInline = ((eDeg - sDeg + 360) % 360) >= 24;
            return (
              <g
                key={`${feat.name}-${idx}`}
                className="cursor-pointer transition-opacity hover:opacity-100 opacity-90"
                onMouseEnter={() =>
                  setHovered({
                    title: feat.name,
                    detail: `${FEATURE_LABELS[feat.type]} · ${feat.start.toLocaleString()}–${feat.end.toLocaleString()} bp (${feat.strand === 1 ? '+' : '−'} strand)${feat.note ? ` · ${feat.note}` : ''}`,
                    color,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <path d={d} fill={color} stroke={palette.isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.2" />
                {showInline && (
                  <text
                    x={lx}
                    y={ly}
                    textAnchor={((midDeg % 360) + 360) % 360 <= 180 ? 'start' : 'end'}
                    dominantBaseline="central"
                    fill={textMain}
                    fontSize="9.5"
                    fontWeight="600"
                    className="pointer-events-none"
                  >
                    {feat.name.length > 16 ? feat.name.slice(0, 15) + '…' : feat.name}
                  </text>
                )}
              </g>
            );
          })}

          {/* Designed PCR pair arcs */}
          {pairs.slice(0, 3).map((p) => {
            const isSel = selectedPair?.id === p.id;
            const fwdDeg1 = toDeg(p.forward.start);
            const fwdDeg2 = toDeg(Math.max(p.forward.end, p.forward.start + Math.ceil(len * 0.015)));
            const revEnd = p.reverse ? p.reverse.end : p.forward.end;
            const revStart = p.reverse ? p.reverse.start : p.forward.start;
            return (
              <g
                key={p.id}
                className="cursor-pointer"
                opacity={isSel ? 1 : 0.35}
                onClick={() => onSelectPair(p.id)}
                onMouseEnter={() =>
                  setHovered({
                    title: `PCR Pair #${p.rank} (${p.productSize} bp)`,
                    detail: `Fwd ${p.forward.start}–${p.forward.end} · Tm ${p.forward.tm.toFixed(1)} °C${p.reverse ? ` · Rev ${p.reverse.start}–${p.reverse.end}` : ''}`,
                    color: palette.fwd,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <path
                  d={describeArcBand(cx, cy, rPrimer - 5, rPrimer + 4, fwdDeg1, fwdDeg2, 1)}
                  fill={palette.fwd}
                />
                {p.reverse && (
                  <path
                    d={describeArcBand(cx, cy, rPrimer - 5, rPrimer + 4, toDeg(revStart), toDeg(Math.max(revEnd, revStart + Math.ceil(len * 0.015))), -1)}
                    fill={palette.rev}
                  />
                )}
              </g>
            );
          })}

          {/* Universal sequencing primer overlay */}
          {showUniversalOnMap &&
            universalMatches.map((m) => {
              const s = toDeg(m.start);
              const e = toDeg(Math.max(m.end, m.start + Math.ceil(len * 0.016)));
              return (
                <path
                  key={`${m.primer.id}-${m.start}`}
                  d={describeArcBand(cx, cy, rUniv - 4, rUniv + 3, s, e, m.strand)}
                  fill="#06B6D4"
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setHovered({
                      title: `${m.primer.name} (universal)`,
                      detail: `${m.start}–${m.end} bp · ${m.strand === 1 ? 'Forward (+)' : 'Reverse (−)'} · ${m.mismatches} mm · Tm ${m.tm.toFixed(1)} °C`,
                      color: '#06B6D4',
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}

          {/* Center plasmid readout */}
          <text
            x={cx}
            y={cy - 10}
            textAnchor="middle"
            fill={textMain}
            fontSize="15"
            fontWeight="700"
          >
            {(plasmidName || analysis.name).length > 24
              ? (plasmidName || analysis.name).slice(0, 23) + '…'
              : (plasmidName || analysis.name)}
          </text>
          <text
            x={cx}
            y={cy + 12}
            textAnchor="middle"
            fill={textMuted}
            fontSize="12"
            className="font-mono-tabular"
          >
            {analysis.length.toLocaleString()} bp · GC {analysis.gcPct.toFixed(1)}%
          </text>
          <text
            x={cx}
            y={cy + 30}
            textAnchor="middle"
            fill={textMuted}
            fontSize="10.5"
          >
            {features.length > 0 ? `${features.length} annotated features` : 'Circular topology'}
          </text>
        </svg>

        {/* Coordinate HUD */}
        <div className="min-h-[26px] mt-1 text-center text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
          {hovered ? (
            <span className="inline-flex flex-wrap items-center justify-center gap-2">
              <span className="font-semibold" style={{ color: hovered.color }}>{hovered.title}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>{hovered.detail}</span>
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">
              Hover any feature arc, primer arrow, or restriction cutter to inspect coordinates
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
