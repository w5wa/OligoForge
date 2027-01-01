import { useMemo, useState } from 'react';
import type {
  PcrMode,
  PlasmidFeature,
  PlasmidTopology,
  PrimerPair,
  RestrictionEnzyme,
  SequenceAnalysis,
  UniversalPrimerMatch,
} from '../types/primer';
import { scanRestrictionSites } from '../utils/restrictionScanner';
import type { ColorPalette } from '../utils/themePalettes';
import { CircularPlasmidMap } from './CircularPlasmidMap';

interface GenomeMapProps {
  analysis: SequenceAnalysis;
  pairs: PrimerPair[];
  selectedPairId: string | null;
  onSelectPair: (id: string) => void;
  mode: PcrMode;
  enzymes: RestrictionEnzyme[];
  palette: ColorPalette;
  mapView?: PlasmidTopology;
  onChangeMapView?: (view: PlasmidTopology) => void;
  plasmidName?: string;
  plasmidFeatures?: PlasmidFeature[];
  universalMatches?: UniversalPrimerMatch[];
  showUniversalOnMap?: boolean;
  onPickEnzymeForDigest?: (enzymeName: string) => void;
}

export function GenomeMap({
  analysis,
  pairs,
  selectedPairId,
  onSelectPair,
  mode,
  enzymes,
  palette,
  mapView,
  onChangeMapView,
  plasmidName,
  plasmidFeatures = [],
  universalMatches = [],
  showUniversalOnMap = true,
  onPickEnzymeForDigest,
}: GenomeMapProps) {
  const [hoverPos, setHoverPos] = useState<number | null>(null);
  const [showEnzymes, setShowEnzymes] = useState(true);
  const [localView, setLocalView] = useState<PlasmidTopology>('linear');
  const activeView = mapView ?? localView;
  const setActiveView = (v: PlasmidTopology) => {
    setLocalView(v);
    onChangeMapView?.(v);
  };
  const len = Math.max(1, analysis.length);
  const svgWidth = 980;
  const padX = 44;
  const trackW = svgWidth - padX * 2;
  const toX = (pos: number) => padX + ((pos - 1) / Math.max(1, len - 1)) * trackW;

  // Unique 6+ cutters for crisp SnapGene-style enzyme callout labels
  const uniqueCutters = useMemo(() => {
    if (!showEnzymes || !enzymes.length) return [];
    const hits = scanRestrictionSites(analysis.cleanSequence, enzymes);
    const list = hits
      .filter((h) => h.count === 1 && h.enzyme.site.length >= 6)
      .sort((a, b) => a.positions[0] - b.positions[0]);

    // Filter out extremely crowded labels (> 10 labels in small span) to maintain legibility
    const placed: { name: string; pos: number; x: number; row: number }[] = [];
    for (const h of list.slice(0, 14)) {
      const pos = h.positions[0];
      const x = toX(pos);
      let row = 0;
      for (const p of placed) {
        if (Math.abs(p.x - x) < 76 && p.row === row) row = (row + 1) % 3;
      }
      placed.push({ name: h.enzyme.name, pos, x, row });
    }
    return placed;
  }, [showEnzymes, enzymes, analysis.cleanSequence, len]);

  const rawStep = len / 8;
  const niceSteps = [25, 50, 100, 150, 200, 250, 500, 1000, 2000];
  const tickStep = niceSteps.find((s) => s >= rawStep) ?? Math.ceil(rawStep / 500) * 500;
  const ticks: number[] = [1];
  for (let p = tickStep; p < len; p += tickStep) ticks.push(p);
  if (len - ticks[ticks.length - 1] > tickStep * 0.35) ticks.push(len);

  const selected = pairs.find((p) => p.id === selectedPairId) ?? pairs[0] ?? null;

  const backboneY = showEnzymes ? 92 : 60;
  const primerTrackY = backboneY + 32;
  const gcTopY = primerTrackY + 52;
  const gcHeight = 40;
  const svgHeight = gcTopY + gcHeight + 34;

  const gcCoords = analysis.gcProfile.map((pt) => {
    const x = toX(pt.pos);
    const y = gcTopY + gcHeight - (Math.max(0, Math.min(100, pt.gc)) / 100) * gcHeight;
    return { x, y };
  });
  const gcPoints = gcCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const gcAreaPath = gcCoords.length > 1
    ? `M ${gcCoords[0].x.toFixed(1)},${gcTopY + gcHeight} ` +
      gcCoords.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
      ` L ${gcCoords[gcCoords.length - 1].x.toFixed(1)},${gcTopY + gcHeight} Z`
    : '';

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgWidth;
    if (relX < padX || relX > svgWidth - padX) {
      setHoverPos(null);
      return;
    }
    const bp = Math.round(1 + ((relX - padX) / trackW) * (len - 1));
    setHoverPos(Math.max(1, Math.min(len, bp)));
  };

  const hoveredGc = hoverPos
    ? analysis.gcProfile.reduce(
        (prev, curr) =>
          Math.abs(curr.pos - hoverPos) < Math.abs(prev.pos - hoverPos) ? curr : prev,
        analysis.gcProfile[0] ?? { pos: hoverPos, gc: analysis.gcPct }
      )?.gc
    : null;

  const inkMuted = palette.isDark ? '#94A3B8' : '#64748B';
  const trackFill = palette.isDark ? '#243045' : '#E2E8F0';
  const gridStroke = palette.isDark ? '#243045' : '#CBD5E1';
  const gcBg = palette.isDark ? '#0F172A' : '#F8FAFC';

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-md">
            {(['linear', 'circular'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setActiveView(v)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-sm capitalize transition-colors ${
                  activeView === v
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <span className="font-mono-tabular">{analysis.length.toLocaleString()} bp</span>
          {uniqueCutters.length > 0 && activeView === 'linear' && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span style={{ color: palette.enzyme }}>{uniqueCutters.length} unique cutters labeled</span>
            </>
          )}
          {analysis.cpgIslands.length > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span style={{ color: palette.cpg }}>{analysis.cpgIslands.length} CpG {analysis.cpgIslands.length === 1 ? 'island' : 'islands'}</span>
            </>
          )}
          {analysis.junctions.length > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span style={{ color: palette.junction }}>{analysis.junctions.length} splice {analysis.junctions.length === 1 ? 'junction' : 'junctions'}</span>
            </>
          )}
        </div>

        {activeView === 'linear' && (
          <div className="flex items-center gap-4 text-[11px] font-mono-tabular">
            <label className="inline-flex items-center gap-1.5 font-sans text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showEnzymes}
                onChange={(e) => setShowEnzymes(e.target.checked)}
                className="rounded border-slate-300"
              />
              Enzymes
            </label>
            <span className="text-slate-500 dark:text-slate-400">
              {hoverPos !== null ? (
                <span className="text-slate-900 dark:text-slate-100 font-medium">
                  pos {hoverPos} bp · GC {hoveredGc?.toFixed(1)}%
                </span>
              ) : (
                'Hover for coordinates'
              )}
            </span>
          </div>
        )}
      </div>

      {activeView === 'circular' ? (
        <CircularPlasmidMap
          analysis={analysis}
          plasmidName={plasmidName}
          features={plasmidFeatures}
          pairs={pairs}
          selectedPairId={selectedPairId}
          onSelectPair={onSelectPair}
          enzymes={enzymes}
          palette={palette}
          universalMatches={universalMatches}
          showUniversalOnMap={showUniversalOnMap}
          onPickEnzymeForDigest={onPickEnzymeForDigest}
        />
      ) : (
      <div className="px-4 py-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full min-w-[680px] h-auto select-none cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverPos(null)}
          role="img"
          aria-label="SnapGene-inspired interactive DNA map showing Start/End markers, unique restriction enzyme sites, ORFs, CpG islands, primers, and GC content"
        >
          <defs>
            <linearGradient id={`gcFill-${palette.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.gcLine} stopOpacity="0.28" />
              <stop offset="100%" stopColor={palette.gcLine} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* SnapGene-style Start & End markers */}
          <g>
            <line x1={padX} y1={backboneY - 18} x2={padX} y2={backboneY} stroke={palette.startEnd} strokeWidth="1.5" />
            <text x={padX} y={backboneY - 22} className="text-[10px] font-sans font-bold" fill={palette.startEnd}>
              Start
            </text>

            <line x1={svgWidth - padX} y1={backboneY - 18} x2={svgWidth - padX} y2={backboneY} stroke={palette.startEnd} strokeWidth="1.5" />
            <text x={svgWidth - padX} y={backboneY - 22} textAnchor="end" className="text-[10px] font-sans font-bold" fill={palette.startEnd}>
              End
            </text>
          </g>

          {/* Unique 6+ Cutter Enzyme Callout Stems */}
          {showEnzymes && uniqueCutters.map((enz) => {
            const labelY = backboneY - 26 - enz.row * 16;
            return (
              <g key={enz.name}>
                <line
                  x1={enz.x}
                  y1={labelY + 3}
                  x2={enz.x}
                  y2={backboneY}
                  stroke={palette.enzyme}
                  strokeOpacity="0.55"
                  strokeWidth="1"
                />
                <text
                  x={enz.x}
                  y={labelY}
                  textAnchor="middle"
                  className="text-[10px] font-sans font-semibold italic"
                  fill={palette.enzyme}
                >
                  {enz.name}
                  <title>{`${enz.name} cuts once at ${enz.pos} bp`}</title>
                </text>
              </g>
            );
          })}

          {/* Main DNA double-strand style backbone */}
          <rect x={padX} y={backboneY} width={trackW} height={11} rx="3" fill={trackFill} />

          {/* CpG Islands */}
          {analysis.cpgIslands.map((isl, idx) => {
            const x1 = toX(isl.start);
            const x2 = toX(isl.end);
            return (
              <g key={idx}>
                <rect
                  x={x1}
                  y={backboneY - 2}
                  width={Math.max(4, x2 - x1)}
                  height={15}
                  rx="3"
                  fill={palette.cpg}
                  fillOpacity="0.24"
                  stroke={palette.cpg}
                  strokeWidth="1.2"
                />
                <title>{`CpG Island: ${isl.start}–${isl.end} bp (${isl.length} bp, GC ${isl.gcPct}%, Obs/Exp ${isl.obsExp})`}</title>
              </g>
            );
          })}

          {/* Primary ORF overlay */}
          {analysis.orfs.slice(0, 1).map((orf, idx) => {
            const x1 = toX(orf.start);
            const x2 = toX(orf.end);
            return (
              <g key={idx}>
                <rect
                  x={x1}
                  y={backboneY + 2.5}
                  width={Math.max(4, x2 - x1)}
                  height={6}
                  rx="2"
                  fill={palette.orf}
                  fillOpacity="0.82"
                />
                <title>{`ORF frame +${orf.frame}: ${orf.start}–${orf.end} bp (${orf.lengthAa} aa)`}</title>
              </g>
            );
          })}

          {/* Coordinate tick marks below backbone */}
          {ticks.map((t) => {
            const x = toX(t);
            return (
              <g key={t}>
                <line x1={x} y1={backboneY + 11} x2={x} y2={backboneY + 16} stroke={inkMuted} strokeWidth="1" />
                <text x={x} y={backboneY + 25} textAnchor="middle" fill={inkMuted} className="text-[9.5px] font-mono">
                  {t}
                </text>
              </g>
            );
          })}

          {/* Intron-exon junctions */}
          {analysis.junctions.map((jPos) => {
            const x = toX(jPos);
            return (
              <g key={jPos}>
                <line x1={x} y1={backboneY - 8} x2={x} y2={primerTrackY + 34} stroke={palette.junction} strokeWidth="1.5" strokeDasharray="3 2" />
                <polygon points={`${x - 4},${backboneY - 8} ${x + 4},${backboneY - 8} ${x},${backboneY - 2}`} fill={palette.junction} />
                <title>{`Exon-exon junction at ${jPos} bp`}</title>
              </g>
            );
          })}

          {/* Top 6 candidate primer spans */}
          {pairs.slice(0, 6).map((p, idx) => {
            const isSel = selected?.id === p.id;
            const yBase = isSel ? primerTrackY + 10 : primerTrackY + 29 + (idx % 3) * 6;
            const fx1 = toX(p.forward.start);
            const fx2 = toX(p.forward.end);
            const rx1 = p.reverse ? toX(p.reverse.start) : fx2;
            const rx2 = p.reverse ? toX(p.reverse.end) : fx2;

            if (!isSel) {
              return (
                <g
                  key={p.id}
                  onClick={() => onSelectPair(p.id)}
                  className="cursor-pointer opacity-35 hover:opacity-85 transition-opacity"
                >
                  <line x1={fx1} y1={yBase} x2={rx2} y2={yBase} stroke={inkMuted} strokeWidth="2.5" strokeLinecap="round" />
                  <title>{`Pair #${p.rank}: ${p.forward.start}–${p.reverse?.end ?? p.forward.end} (${p.productSize} bp, score ${p.score})`}</title>
                </g>
              );
            }

            return (
              <g key={p.id}>
                {mode !== 'sequencing' && p.reverse && (
                  <>
                    <rect
                      x={fx1}
                      y={yBase + 3}
                      width={Math.max(4, rx2 - fx1)}
                      height={5}
                      rx="2"
                      fill={palette.fwd}
                      fillOpacity="0.2"
                    />
                    <text
                      x={(fx1 + rx2) / 2}
                      y={yBase - 4}
                      textAnchor="middle"
                      fill={palette.fwd}
                      className="text-[10.5px] font-mono font-semibold"
                    >
                      {p.productSize} bp amplicon · Pair #{p.rank}
                    </text>
                  </>
                )}
                {/* Forward primer arrow */}
                <polygon
                  points={`${fx1},${yBase} ${Math.max(fx1 + 6, fx2 - 4)},${yBase} ${Math.max(fx1 + 10, fx2)},${yBase + 5.5} ${Math.max(fx1 + 6, fx2 - 4)},${yBase + 11} ${fx1},${yBase + 11}`}
                  fill={palette.fwd}
                />
                {/* Reverse primer arrow */}
                {p.reverse && (
                  <polygon
                    points={`${rx2},${yBase} ${Math.min(rx2 - 6, rx1 + 4)},${yBase} ${Math.min(rx2 - 10, rx1)},${yBase + 5.5} ${Math.min(rx2 - 6, rx1 + 4)},${yBase + 11} ${rx2},${yBase + 11}`}
                    fill={palette.rev}
                  />
                )}
              </g>
            );
          })}

          {/* GC% Window track */}
          <text x={padX} y={gcTopY - 6} fill={inkMuted} className="text-[10px] font-sans">
            GC content (40 bp sliding window)
          </text>
          <rect x={padX} y={gcTopY} width={trackW} height={gcHeight} rx="3" fill={gcBg} stroke={gridStroke} strokeWidth="1" />
          <line
            x1={padX}
            y1={gcTopY + gcHeight / 2}
            x2={svgWidth - padX}
            y2={gcTopY + gcHeight / 2}
            stroke={gridStroke}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text x={padX - 6} y={gcTopY + 8} textAnchor="end" fill={inkMuted} className="text-[9px] font-mono">100</text>
          <text x={padX - 6} y={gcTopY + gcHeight / 2 + 3} textAnchor="end" fill={inkMuted} className="text-[9px] font-mono">50</text>
          <text x={padX - 6} y={gcTopY + gcHeight} textAnchor="end" fill={inkMuted} className="text-[9px] font-mono">0</text>
          {gcAreaPath && <path d={gcAreaPath} fill={`url(#gcFill-${palette.id})`} />}
          {gcPoints.length > 1 && (
            <polyline
              fill="none"
              stroke={palette.gcLine}
              strokeWidth="1.8"
              strokeLinejoin="round"
              points={gcPoints.join(' ')}
            />
          )}

          {/* Hover crosshair */}
          {hoverPos !== null && (
            <line
              x1={toX(hoverPos)}
              y1={backboneY - 12}
              x2={toX(hoverPos)}
              y2={gcTopY + gcHeight}
              stroke={palette.accent}
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Inline Legend */}
          <g transform={`translate(${padX}, ${svgHeight - 10})`} fill={inkMuted} className="text-[10px] font-sans">
            <rect x={0} y={-7} width={11} height={6} fill={palette.fwd} rx="1.5" />
            <text x={15} y={0}>Fwd (5&apos;→3&apos;)</text>

            <rect x={92} y={-7} width={11} height={6} fill={palette.rev} rx="1.5" />
            <text x={107} y={0}>Rev (3&apos;←5&apos;)</text>

            <rect x={184} y={-7} width={11} height={6} fill={palette.orf} rx="1.5" />
            <text x={199} y={0}>Primary ORF</text>

            <rect x={282} y={-7} width={11} height={6} fill={palette.cpg} fillOpacity="0.35" stroke={palette.cpg} strokeWidth="0.9" rx="1.5" />
            <text x={297} y={0}>CpG island</text>

            <line x1={374} y1={-4} x2={387} y2={-4} stroke={palette.junction} strokeWidth="1.5" strokeDasharray="3 2" />
            <text x={392} y={0}>Exon junction</text>

            <line x1={482} y1={-8} x2={482} y2={0} stroke={palette.enzyme} strokeWidth="1.5" />
            <text x={488} y={0}>Unique cutter</text>
          </g>
        </svg>
      </div>
      )}
    </div>
  );
}
