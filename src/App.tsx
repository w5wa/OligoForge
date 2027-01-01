import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Disc,
  Download,
  ExternalLink,
  Upload,
} from 'lucide-react';
import type {
  DesignParams,
  DesignResponse,
  PcrMode,
  PlasmidRecord,
  PlasmidTopology,
  PrimerPair,
  ReactionConditions,
  RestrictionEnzyme,
  SavedPrimerRecord,
} from './types/primer';
import { SAMPLE_PRESETS } from './data/sampleSequences';
import { RESTRICTION_ENZYMES } from './data/restrictionEnzymes';
import { COLOR_PALETTES, getPalette, type ColorThemeId } from './utils/themePalettes';
import { DesignOptionsMenu } from './components/DesignOptionsMenu';
import { GenomeMap } from './components/GenomeMap';
import { SequenceViewer } from './components/SequenceViewer';
import { EnzymeInspectorTab } from './components/EnzymeInspectorTab';
import { PrimerBuilderTab } from './components/PrimerBuilderTab';
import { CpgIslandsTab } from './components/CpgIslandsTab';
import { GelAndDigestTab } from './components/GelAndDigestTab';
import { PlasmidBrowserModal } from './components/PlasmidBrowserModal';
import { OligoOrderExport } from './components/OligoOrderExport';
import { DimerAlignmentCard, HairpinCard } from './components/DimerAlignmentCard';
import { DimersView } from './components/DimersView';
import { SavedView } from './components/SavedView';
import { RustBackendView } from './components/RustBackendView';
import { AboutView } from './components/AboutView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { scanUniversalPrimers } from './utils/molecularBiology';
import {
  designPrimersOfflineFirst,
  fetchEnzymesOfflineFirst,
} from './utils/engineClient';

type AppTab = 'design' | 'dimers' | 'saved' | 'rust' | 'about';
type WorkspaceView = 'map' | 'sequence' | 'enzymes' | 'cpg' | 'gel' | 'builder' | 'primers';
type SortKey = 'rank' | 'productSize' | 'deltaTm' | 'cross3' | 'score';

const STORAGE_KEY = 'oligoforge.savedPrimers.v1';
const THEME_KEY = 'oligoforge.colorTheme.v1';

const DEFAULT_REACTION: ReactionConditions = {
  monovalent_mM: 50,
  mg_mM: 1.5,
  dntp_mM: 0.2,
  primer_nM: 200,
  dmso_pct: 0,
};

const MODES: { id: PcrMode; label: string }[] = [
  { id: 'standard', label: 'Standard' },
  { id: 'realtime', label: 'Real-Time' },
  { id: 'bisulphite', label: 'Bisulphite' },
  { id: 'sequencing', label: 'Sequencing' },
];

const WORKSPACE_TABS: { id: WorkspaceView; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'sequence', label: 'Sequence' },
  { id: 'enzymes', label: 'Enzymes' },
  { id: 'cpg', label: 'CpG Islands' },
  { id: 'gel', label: 'Gel & Digest' },
  { id: 'builder', label: 'Primer Builder' },
  { id: 'primers', label: 'Primers' },
];

const INITIAL_PRESET = SAMPLE_PRESETS[0];

function buildDefaultParams(mode: PcrMode): DesignParams {
  const preset = SAMPLE_PRESETS.find((p) => p.mode === mode) ?? INITIAL_PRESET;
  return {
    mode,
    sequence: preset.sequence,
    sequenceName: preset.sequenceName,
    genomicSequence: preset.genomicSequence ?? '',
    reaction: { ...DEFAULT_REACTION },
    minLength: preset.suggestedParams.minLength ?? 18,
    maxLength: preset.suggestedParams.maxLength ?? 24,
    minTm: preset.suggestedParams.minTm ?? 57,
    maxTm: preset.suggestedParams.maxTm ?? 63,
    maxDeltaTm: 2.5,
    minGc: preset.suggestedParams.minGc ?? 40,
    maxGc: preset.suggestedParams.maxGc ?? 65,
    minAmplicon: preset.suggestedParams.minAmplicon ?? 150,
    maxAmplicon: preset.suggestedParams.maxAmplicon ?? 450,
    requireGcClamp3Prime: mode !== 'bisulphite',
    maxPolyX: 4,
    max3PrimeSelfComp: 4,
    maxAnyDimerDg: -9,
    maxExtensibleDimerDg: -6,
    maxHairpinDg: -4.5,
    detectOrf: true,
    fwdOverhang: preset.suggestedParams.fwdOverhang ?? '',
    revOverhang: preset.suggestedParams.revOverhang ?? '',
    keepInFrame: preset.suggestedParams.keepInFrame ?? true,
    junctions: [],
    requireSpanJunction: preset.suggestedParams.requireSpanJunction ?? false,
    minFlankEachSide: 4,
    bisulphiteStrand: preset.suggestedParams.bisulphiteStrand ?? 'sense',
    requireConverted3Prime: preset.suggestedParams.requireConverted3Prime ?? true,
    maxCpgInPrimer: preset.suggestedParams.maxCpgInPrimer ?? 0,
    excludeRepeats: true,
    seqSpacing: preset.suggestedParams.seqSpacing ?? 450,
    seqBidirectional: false,
    maxResults: 20,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('design');
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('map');
  const [themeId, setThemeId] = useState<ColorThemeId>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as ColorThemeId | null;
      return COLOR_PALETTES.some((p) => p.id === saved) ? (saved as ColorThemeId) : 'vibrant';
    } catch {
      return 'vibrant';
    }
  });
  const palette = useMemo(() => getPalette(themeId), [themeId]);

  const [params, setParams] = useState<DesignParams>(() => buildDefaultParams('standard'));
  const [selectedPresetId, setSelectedPresetId] = useState<string>(INITIAL_PRESET.id);
  const [enzymes, setEnzymes] = useState<RestrictionEnzyme[]>(RESTRICTION_ENZYMES);
  const [result, setResult] = useState<DesignResponse | null>(null);
  const [selectedPairId, setSelectedPairId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortAsc, setSortAsc] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [seqExpanded, setSeqExpanded] = useState(false);
  const [dimerPrefill, setDimerPrefill] = useState({ fwd: '', rev: '' });
  const [mixRxns, setMixRxns] = useState(10);
  const [mixVol, setMixVol] = useState(25);
  const [plasmidModalOpen, setPlasmidModalOpen] = useState(false);
  const [activePlasmid, setActivePlasmid] = useState<PlasmidRecord | null>(null);
  const [mapView, setMapView] = useState<PlasmidTopology>('linear');
  const [topology, setTopology] = useState<PlasmidTopology>('linear');
  const [univMaxMm, setUnivMaxMm] = useState<number>(1);
  const [showUniversalOnMap, setShowUniversalOnMap] = useState(true);
  const [preferredDigestEnzyme, setPreferredDigestEnzyme] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [savedRecords, setSavedRecords] = useState<SavedPrimerRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedPrimerRecord[]) : [];
    } catch {
      return [];
    }
  });

  // Sync vibrant palette variables + Tailwind v4 .dark class
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent', palette.accent);
    root.style.setProperty('--fwd-color', palette.fwd);
    root.style.setProperty('--fwd-soft', palette.fwdSoft);
    root.style.setProperty('--rev-color', palette.rev);
    root.style.setProperty('--rev-soft', palette.revSoft);
    root.classList.toggle('dark', palette.isDark);
    try {
      localStorage.setItem(THEME_KEY, themeId);
    } catch {
      // ignore
    }
  }, [palette, themeId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedRecords));
    } catch {
      // ignore storage quota errors
    }
  }, [savedRecords]);

  useEffect(() => {
    void fetchEnzymesOfflineFirst().then((list) => {
      if (list.length > 0) setEnzymes(list);
    });
  }, []);

  const runDesign = useCallback(async (overrideParams?: DesignParams) => {
    const payload = overrideParams ?? params;
    setLoading(true);
    setError(null);
    try {
      const json = await designPrimersOfflineFirst(payload);
      setResult(json as DesignResponse);
      const firstId = json.pairs?.[0]?.id ?? null;
      setSelectedPairId(firstId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Primer design failed.');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    void runDesign(params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModeChange = (mode: PcrMode) => {
    const preset = SAMPLE_PRESETS.find((p) => p.mode === mode) ?? INITIAL_PRESET;
    setSelectedPresetId(preset.id);
    setActivePlasmid(null);
    setTopology('linear');
    setMapView('linear');
    const next = buildDefaultParams(mode);
    setParams(next);
    void runDesign(next);
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setActivePlasmid(null);
    setTopology('linear');
    setMapView('linear');
    const next: DesignParams = {
      ...buildDefaultParams(preset.mode),
      sequence: preset.sequence,
      sequenceName: preset.sequenceName,
      genomicSequence: preset.genomicSequence ?? '',
    };
    setParams(next);
    void runDesign(next);
  };

  const handleLoadPlasmid = (plasmid: PlasmidRecord) => {
    setActivePlasmid(plasmid);
    setTopology(plasmid.topology);
    setMapView(plasmid.topology);
    setWorkspaceView('map');
    const next: DesignParams = {
      ...buildDefaultParams('standard'),
      sequence: plasmid.sequence,
      sequenceName: plasmid.addgeneId ? `${plasmid.name} (Addgene #${plasmid.addgeneId})` : plasmid.name,
      genomicSequence: '',
      fwdOverhang: '',
      revOverhang: '',
      maxAmplicon: Math.min(2000, Math.max(250, Math.round(plasmid.lengthBp * 0.25))),
    };
    setParams(next);
    void runDesign(next);
  };

  const handleFastaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const firstHeader = text.split(/\r?\n/).find((l) => l.trim().startsWith('>'));
    const next: DesignParams = {
      ...params,
      sequence: text,
      sequenceName: firstHeader ? firstHeader.replace(/^>/, '').trim() : file.name,
    };
    setParams(next);
    void runDesign(next);
    e.target.value = '';
  };

  const sortedPairs = useMemo(() => {
    const list = result?.pairs ? [...result.pairs] : [];
    list.sort((a, b) => {
      let va = 0;
      let vb = 0;
      if (sortKey === 'rank') { va = a.rank; vb = b.rank; }
      else if (sortKey === 'productSize') { va = a.productSize; vb = b.productSize; }
      else if (sortKey === 'deltaTm') { va = a.deltaTm; vb = b.deltaTm; }
      else if (sortKey === 'cross3') { va = a.crossDimer3Prime?.dg37 ?? 0; vb = b.crossDimer3Prime?.dg37 ?? 0; }
      else if (sortKey === 'score') { va = a.score; vb = b.score; }
      return sortAsc ? va - vb : vb - va;
    });
    return list;
  }, [result, sortKey, sortAsc]);

  const selectedPair: PrimerPair | null = useMemo(() => {
    if (!result?.pairs.length) return null;
    return result.pairs.find((p) => p.id === selectedPairId) ?? result.pairs[0];
  }, [result, selectedPairId]);

  const universalMatches = useMemo(() => {
    if (!result?.analysis.cleanSequence) return [];
    return scanUniversalPrimers(result.analysis.cleanSequence, univMaxMm, params.reaction, topology);
  }, [result?.analysis.cleanSequence, univMaxMm, params.reaction, topology]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(key === 'rank' || key === 'deltaTm');
    }
  };

  const copyText = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleSavePair = (pair: PrimerPair) => {
    const exists = savedRecords.some((r) => r.pair.id === pair.id && r.sequenceName === (result?.analysis.name ?? ''));
    if (exists) return;
    const rec: SavedPrimerRecord = {
      id: `${Date.now()}-${pair.id}`,
      savedAt: new Date().toISOString(),
      label: `${(result?.analysis.name ?? 'Target').slice(0, 26)} #${pair.rank}`,
      notes: '',
      mode: pair.mode,
      sequenceName: result?.analysis.name ?? 'Target sequence',
      pair,
    };
    setSavedRecords((prev) => [rec, ...prev]);
    setCopiedKey(`save-${pair.id}`);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const buildTsv = () => {
    const header = [
      'Rank', 'Mode', 'Fwd_5to3_Full', 'Fwd_Binding', 'Fwd_Start', 'Fwd_End', 'Fwd_Len', 'Fwd_Tm', 'Fwd_GC%',
      'Rev_5to3_Full', 'Rev_Binding', 'Rev_Start', 'Rev_End', 'Rev_Len', 'Rev_Tm', 'Rev_GC%',
      'Product_bp', 'Amplicon_Tm', 'Delta_Tm', 'Optimal_Ta', 'Cross_3p_dG', 'Score', 'Flags',
    ];
    const rows = sortedPairs.map((p) => [
      p.rank, p.mode, p.forward.fullSeqWithOverhang, p.forward.seq, p.forward.start, p.forward.end, p.forward.length, p.forward.tm, p.forward.gcPct,
      p.reverse?.fullSeqWithOverhang ?? '', p.reverse?.seq ?? '', p.reverse?.start ?? '', p.reverse?.end ?? '', p.reverse?.length ?? '', p.reverse?.tm ?? '', p.reverse?.gcPct ?? '',
      p.productSize, p.ampliconTm, p.deltaTm, p.optimalTa, p.crossDimer3Prime?.dg37 ?? 0, p.score, p.flags.join('; '),
    ]);
    return [header.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');
  };

  const downloadFile = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportFasta = () => {
    const lines = sortedPairs.flatMap((p) => {
      const f = `>pair${p.rank}_F_${p.forward.start}-${p.forward.end}_Tm${p.forward.tm}\n${p.forward.fullSeqWithOverhang}`;
      if (!p.reverse) return [f];
      const r = `>pair${p.rank}_R_${p.reverse.start}-${p.reverse.end}_Tm${p.reverse.tm}\n${p.reverse.fullSeqWithOverhang}`;
      return [f, r];
    });
    downloadFile('oligoforge-primers.fasta', lines.join('\n') + '\n');
  };

  const exportCsv = () => {
    const tsv = buildTsv();
    const csv = tsv
      .split('\n')
      .map((line) =>
        line
          .split('\t')
          .map((cell) => {
            const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
            return `"${safe.replace(/"/g, '""')}"`;
          })
          .join(',')
      )
      .join('\n');
    downloadFile('oligoforge-primers.csv', csv, 'text/csv;charset=utf-8');
  };

  const isSelectedSaved = selectedPair
    ? savedRecords.some((r) => r.pair.id === selectedPair.id && r.sequenceName === (result?.analysis.name ?? ''))
    : false;

  const topScore = result?.pairs[0]?.score ?? null;
  const naEq = result?.naEq_mM ?? 186.8;
  const freeMg = result?.freeMg_mM ?? 1.3;

  const showResultsBlock = workspaceView === 'map' || workspaceView === 'primers';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas-bg)] text-[var(--text-primary)]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 px-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveTab('design')}
          className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          OligoForge
        </button>

        <nav className="flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 overflow-x-auto">
          {(
            [
              { id: 'design', label: 'Design' },
              { id: 'dimers', label: 'Dimers' },
              { id: 'saved', label: 'Saved' },
              { id: 'rust', label: 'Rust Engine' },
              { id: 'about', label: 'About' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="py-1 border-b-2 transition-colors whitespace-nowrap shrink-0"
                style={{
                  borderColor: active ? palette.accent : 'transparent',
                  color: active ? (palette.isDark ? '#FFFFFF' : '#0F172A') : undefined,
                }}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => {
              setActiveTab('design');
              void runDesign();
            }}
            disabled={loading}
            className="px-4 py-2 text-xs font-medium text-white rounded-lg shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
            style={{ backgroundColor: palette.accent }}
          >
            {loading ? 'Designing…' : 'Find Primers'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'design' && (
          <div className="max-w-[1400px] mx-auto px-5 sm:px-6 lg:px-8 py-5 space-y-5">
            {/* Workspace Control Bar: Mode + Options Menu + Preset + Color Theme Swatches */}
            <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg" role="tablist" aria-label="PCR Design Mode">
                  {MODES.map((m) => {
                    const active = params.mode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleModeChange(m.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-all duration-150 ${
                          active
                            ? 'bg-white dark:bg-slate-900 shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        style={active ? { color: palette.accent } : undefined}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <DesignOptionsMenu
                  params={params}
                  enzymes={enzymes}
                  naEq_mM={naEq}
                  freeMg_mM={freeMg}
                  onChange={(next) => setParams((prev) => ({ ...prev, ...next }))}
                  onChangeReaction={(next) =>
                    setParams((prev) => ({ ...prev, reaction: { ...prev.reaction, ...next } }))
                  }
                  onResetDefaults={() => {
                    const fresh = buildDefaultParams(params.mode);
                    setParams(fresh);
                    void runDesign(fresh);
                  }}
                  onApply={() => void runDesign()}
                  loading={loading}
                />

                <div className="relative">
                  <select
                    aria-label="Reference sequence"
                    value={selectedPresetId}
                    onChange={(e) => handleLoadPreset(e.target.value)}
                    className="appearance-none h-9 pl-3 pr-8 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 rounded-lg text-slate-700 dark:text-slate-100 transition-colors"
                  >
                    {SAMPLE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Vibrant Color Theme Picker */}
                <div
                  className="flex items-center gap-1.5 px-2 h-9 bg-slate-100 dark:bg-slate-800 rounded-lg"
                  role="group"
                  aria-label="Color theme"
                >
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 pr-0.5 hidden sm:inline">
                    Theme
                  </span>
                  {COLOR_PALETTES.map((pal) => {
                    const active = themeId === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => setThemeId(pal.id)}
                        title={pal.label}
                        aria-label={`Use ${pal.label} color theme`}
                        className={`w-5 h-5 rounded-full transition-transform ${
                          active ? 'scale-110 ring-2 ring-offset-1 ring-slate-400 dark:ring-slate-300 dark:ring-offset-slate-800' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: pal.swatch }}
                      />
                    );
                  })}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".fa,.fasta,.txt,.seq"
                  className="hidden"
                  onChange={handleFastaUpload}
                />
                <button
                  type="button"
                  onClick={() => setPlasmidModalOpen(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                  title="Browse Addgene plasmids, look up by ID, or import GenBank/FASTA"
                >
                  <Disc className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {activePlasmid ? activePlasmid.name.slice(0, 14) : 'Plasmids'}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  Import FASTA
                </button>
                <button
                  type="button"
                  onClick={() => setSeqExpanded((v) => !v)}
                  className={`h-9 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    seqExpanded
                      ? ''
                      : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                  style={
                    seqExpanded
                      ? { backgroundColor: palette.fwdSoft, color: palette.fwd, borderColor: palette.fwd }
                      : undefined
                  }
                >
                  {seqExpanded ? 'Hide Sequence' : 'Edit Sequence'}
                </button>
              </div>
            </div>

            {/* Expandable Sequence Input Drawer */}
            {seqExpanded && (
              <section className="surface-card p-5 space-y-4">
                <div>
                  <label htmlFor="template-seq" className="block text-xs font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
                    {params.mode === 'realtime'
                      ? 'cDNA / mRNA Sequence (FASTA or raw)'
                      : 'Template DNA Sequence (FASTA or raw)'}
                  </label>
                  <textarea
                    id="template-seq"
                    rows={4}
                    value={params.sequence}
                    onChange={(e) => setParams((prev) => ({ ...prev, sequence: e.target.value }))}
                    className="w-full p-3 font-mono-tabular text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    placeholder=">MyGene&#10;ATGGAGGAGCCGCAGTCAGATC..."
                  />
                </div>
                {params.mode === 'realtime' && (
                  <div>
                    <label htmlFor="genomic-seq" className="block text-xs font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
                      Genomic DNA Sequence (optional — automatic exon-exon junction alignment)
                    </label>
                    <textarea
                      id="genomic-seq"
                      rows={3}
                      value={params.genomicSequence ?? ''}
                      onChange={(e) => setParams((prev) => ({ ...prev, genomicSequence: e.target.value }))}
                      className="w-full p-3 font-mono-tabular text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      placeholder="Paste corresponding genomic sequence with introns…"
                    />
                  </div>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setParams((prev) => ({ ...prev, sequence: '', genomicSequence: '' }))}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSeqExpanded(false);
                      void runDesign();
                    }}
                    className="px-4 py-2 text-xs font-medium text-white rounded-lg transition-opacity hover:opacity-90"
                    style={{ backgroundColor: palette.accent }}
                  >
                    Apply &amp; Find Primers
                  </button>
                </div>
              </section>
            )}

            {/* Template Header + SnapGene-Inspired Workspace Tabs */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                  {result?.analysis.name ?? params.sequenceName ?? 'Template Sequence'}
                </h1>
                {result && (
                  <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                    {result.analysis.length.toLocaleString()} bp · GC {result.analysis.gcPct.toFixed(1)}% · Na⁺ eq {naEq.toFixed(1)} mM · {result.stats.pairsEvaluated.toLocaleString()} pairs in {result.stats.elapsedMs.toFixed(1)} ms
                  </p>
                )}
              </div>

              {/* SnapGene-Inspired Tabs Bar */}
              <div
                className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xs overflow-x-auto"
                role="tablist"
                aria-label="Workspace view"
              >
                {WORKSPACE_TABS.map((tab) => {
                  const active = workspaceView === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setWorkspaceView(tab.id)}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-all"
                      style={{
                        backgroundColor: active ? palette.accent : 'transparent',
                        color: active ? '#FFFFFF' : palette.isDark ? '#CBD5E1' : '#475569',
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="px-4 py-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-lg">
                {error}
              </div>
            )}

            {/* MAP TAB: 4 Metric Tiles + Linear SnapGene Map */}
            {workspaceView === 'map' && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricTile
                    label="Template Length"
                    value={result ? result.analysis.length.toLocaleString() : '—'}
                    unit="bp"
                    sub={
                      result?.analysis.orfs.length
                        ? `ORF +${result.analysis.orfs[0].frame} · ${result.analysis.orfs[0].lengthAa} aa`
                        : 'No ORF detected'
                    }
                    accent={palette.orf}
                  />
                  <MetricTile
                    label="GC Content"
                    value={result ? result.analysis.gcPct.toFixed(1) : '—'}
                    unit="%"
                    sub={
                      result
                        ? `${result.analysis.cpgIslands.length} CpG ${result.analysis.cpgIslands.length === 1 ? 'island' : 'islands'} · ${result.analysis.cpgSites.length} CpGs`
                        : '—'
                    }
                    accent={palette.cpg}
                    onClick={() => setWorkspaceView('cpg')}
                  />
                  <MetricTile
                    label="Selected Pair Score"
                    value={selectedPair ? selectedPair.score.toFixed(1) : topScore !== null ? topScore.toFixed(1) : '—'}
                    unit="/ 100"
                    sub={
                      selectedPair
                        ? `ΔTm ${selectedPair.deltaTm.toFixed(2)} °C · ${selectedPair.productSize} bp`
                        : 'No valid pair'
                    }
                    accent={palette.fwd}
                  />
                  <MetricTile
                    label="Optimal Annealing Ta"
                    value={selectedPair ? selectedPair.optimalTa.toFixed(1) : '—'}
                    unit="°C"
                    sub={
                      selectedPair
                        ? `Amplicon Tm ${selectedPair.ampliconTm.toFixed(1)} °C`
                        : 'Awaiting design'
                    }
                    accent={palette.rev}
                  />
                </div>

                {params.mode === 'realtime' && result && result.analysis.exons.length > 0 && (
                  <div className="surface-card px-5 py-3 text-xs font-mono-tabular text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-5 gap-y-1.5">
                    <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">Exon-Intron Map</span>
                    {result.analysis.exons.map((ex) => (
                      <span key={ex.exonNumber}>
                        Exon {ex.exonNumber} ({ex.cdnaStart}–{ex.cdnaEnd} bp)
                        {ex.intronSizeAfter ? ` → intron ${ex.intronSizeAfter} bp` : ''}
                      </span>
                    ))}
                  </div>
                )}

                {result && (
                  <GenomeMap
                    analysis={result.analysis}
                    pairs={sortedPairs}
                    selectedPairId={selectedPair?.id ?? null}
                    onSelectPair={setSelectedPairId}
                    mode={params.mode}
                    enzymes={enzymes}
                    palette={palette}
                    mapView={mapView}
                    onChangeMapView={setMapView}
                    plasmidName={activePlasmid?.name ?? result.analysis.name}
                    plasmidFeatures={activePlasmid?.features ?? []}
                    universalMatches={universalMatches}
                    showUniversalOnMap={showUniversalOnMap}
                    onPickEnzymeForDigest={(enz) => {
                      setPreferredDigestEnzyme(enz);
                      setWorkspaceView('gel');
                    }}
                  />
                )}
              </>
            )}

            {/* SEQUENCE TAB: Double-Stranded SnapGene Viewer */}
            {workspaceView === 'sequence' && result && (
              <SequenceViewer
                analysis={result.analysis}
                selectedPair={selectedPair}
                mode={params.mode}
                enzymes={enzymes}
                palette={palette}
              />
            )}

            {/* ENZYMES TAB: Cutters Table + SnapGene Inspector Card */}
            {workspaceView === 'enzymes' && result && (
              <EnzymeInspectorTab
                sequence={result.analysis.cleanSequence}
                enzymes={enzymes}
                fwdOverhang={params.fwdOverhang ?? ''}
                revOverhang={params.revOverhang ?? ''}
                onAssignFwd={(name) => {
                  const next = { ...params, mode: 'standard' as PcrMode, fwdOverhang: name };
                  setParams(next);
                  void runDesign(next);
                }}
                onAssignRev={(name) => {
                  const next = { ...params, mode: 'standard' as PcrMode, revOverhang: name };
                  setParams(next);
                  void runDesign(next);
                }}
                palette={palette}
              />
            )}

            {/* CPG ISLANDS TAB: Detailed Breakdown, Obs/Exp Ratios & Methylation Notes */}
            {workspaceView === 'cpg' && result && (
              <CpgIslandsTab
                analysis={result.analysis}
                enzymes={enzymes}
                mode={params.mode}
                onSwitchToBisulphite={() => handleModeChange('bisulphite')}
                palette={palette}
              />
            )}

            {/* GEL & DIGEST TAB: Virtual Agarose Gel + In-Silico Digest + Universal Sequencing Primers */}
            {workspaceView === 'gel' && result && (
              <GelAndDigestTab
                analysis={result.analysis}
                topology={topology}
                onChangeTopology={setTopology}
                enzymes={enzymes}
                pairs={sortedPairs}
                selectedPairId={selectedPair?.id ?? null}
                reaction={params.reaction}
                palette={palette}
                universalMatches={universalMatches}
                maxMismatches={univMaxMm}
                onChangeMaxMismatches={setUnivMaxMm}
                showUniversalOnMap={showUniversalOnMap}
                onToggleUniversalOnMap={() => setShowUniversalOnMap((v) => !v)}
                onSendToDimers={(fwd, rev) => {
                  setDimerPrefill({ fwd, rev });
                  setActiveTab('dimers');
                }}
                preferredEnzyme1={preferredDigestEnzyme}
              />
            )}

            {/* PRIMER BUILDER TAB: Codons / Enzymes / Epitope Tags & Protease Sites */}
            {workspaceView === 'builder' && (
              <PrimerBuilderTab
                enzymes={enzymes}
                reaction={params.reaction}
                initialSeq={selectedPair?.forward.fullSeqWithOverhang}
                onAnalyzeInDimers={(seq) => {
                  setDimerPrefill({ fwd: seq, rev: selectedPair?.reverse?.seq ?? '' });
                  setActiveTab('dimers');
                }}
                palette={palette}
              />
            )}

            {/* Ranked Primer Pairs Table + Breakdown (visible on Map & Primers tabs) */}
            {showResultsBlock && (
              <>
                <section className="surface-card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Ranked {params.mode === 'sequencing' ? 'Sequencing Primers' : 'Primer Pairs'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {sortedPairs.length} shown of {(result?.stats.pairsPassed ?? 0).toLocaleString()} valid
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyText(buildTsv(), 'tsv')}
                        disabled={sortedPairs.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 rounded-md whitespace-nowrap shrink-0"
                      >
                        {copiedKey === 'tsv' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        {copiedKey === 'tsv' ? 'Copied TSV' : 'Copy TSV'}
                      </button>
                      <button
                        type="button"
                        onClick={exportCsv}
                        disabled={sortedPairs.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 rounded-md whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3 h-3" />
                        CSV
                      </button>
                      <OligoOrderExport
                        pairs={sortedPairs.map((p) => ({
                          namePrefix: `${(result?.analysis.name ?? 'Oligo').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 18)}_P${p.rank}`,
                          pair: p,
                        }))}
                        label="Order Sheet"
                      />
                      <button
                        type="button"
                        onClick={exportFasta}
                        disabled={sortedPairs.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 rounded-md whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3 h-3" />
                        FASTA
                      </button>
                    </div>
                  </div>

                  {loading && !result ? (
                    <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400">
                      Calculating nearest-neighbor thermodynamics and primer-dimer alignments…
                    </div>
                  ) : sortedPairs.length === 0 ? (
                    <div className="py-14 px-6 text-center">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">No primer pairs passed the current constraints</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Open the Design Options menu above to widen Tm, GC%, amplicon size, or 3&apos; clamp filters.
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-[340px] overflow-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          <tr>
                            <SortTh label="#" active={sortKey === 'rank'} asc={sortAsc} onClick={() => toggleSort('rank')} />
                            <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Forward (5&apos;→3&apos;)</th>
                            {params.mode !== 'sequencing' && (
                              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Reverse (5&apos;→3&apos;)</th>
                            )}
                            <SortTh label="Product" active={sortKey === 'productSize'} asc={sortAsc} onClick={() => toggleSort('productSize')} align="right" />
                            <th className="px-3.5 py-2.5 font-semibold text-right whitespace-nowrap">Tm F / R</th>
                            <SortTh label="ΔTm" active={sortKey === 'deltaTm'} asc={sortAsc} onClick={() => toggleSort('deltaTm')} align="right" />
                            <th className="px-3.5 py-2.5 font-semibold text-right whitespace-nowrap">GC%</th>
                            <SortTh label="3' Dimer ΔG" active={sortKey === 'cross3'} asc={sortAsc} onClick={() => toggleSort('cross3')} align="right" />
                            <SortTh label="Score" active={sortKey === 'score'} asc={sortAsc} onClick={() => toggleSort('score')} align="right" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {sortedPairs.map((pair) => {
                            const isSel = selectedPair?.id === pair.id;
                            return (
                              <tr
                                key={pair.id}
                                onClick={() => setSelectedPairId(pair.id)}
                                className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                                style={isSel ? { backgroundColor: palette.fwdSoft } : undefined}
                              >
                                <td className="px-3.5 py-2.5 font-mono-tabular font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                  {pair.rank}
                                </td>
                                <td className="px-3.5 py-2.5 font-mono-tabular text-[11.5px] whitespace-nowrap">
                                  <span className="font-medium" style={{ color: palette.fwd }}>{pair.forward.seq}</span>
                                  <span className="text-slate-400 dark:text-slate-500 ml-2 text-[10.5px]">({pair.forward.start}–{pair.forward.end})</span>
                                </td>
                                {params.mode !== 'sequencing' && (
                                  <td className="px-3.5 py-2.5 font-mono-tabular text-[11.5px] whitespace-nowrap">
                                    <span className="font-medium" style={{ color: palette.rev }}>{pair.reverse?.seq}</span>
                                    <span className="text-slate-400 dark:text-slate-500 ml-2 text-[10.5px]">({pair.reverse?.start}–{pair.reverse?.end})</span>
                                  </td>
                                )}
                                <td className="px-3.5 py-2.5 text-right font-mono-tabular text-slate-800 dark:text-slate-100 whitespace-nowrap">
                                  {pair.productSize} bp
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono-tabular text-slate-800 dark:text-slate-100 whitespace-nowrap">
                                  {pair.forward.tm.toFixed(1)}
                                  {pair.reverse ? ` / ${pair.reverse.tm.toFixed(1)}` : ''}°
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {pair.deltaTm.toFixed(2)}°
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {pair.forward.gcPct.toFixed(0)}
                                  {pair.reverse ? `/${pair.reverse.gcPct.toFixed(0)}` : ''}%
                                </td>
                                <td className={`px-3.5 py-2.5 text-right font-mono-tabular whitespace-nowrap ${
                                  (pair.crossDimer3Prime?.dg37 ?? 0) <= -5 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-600 dark:text-slate-300'
                                }`}>
                                  {(pair.crossDimer3Prime?.dg37 ?? pair.forward.selfDimer3Prime.dg37).toFixed(2)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                  <div className="inline-flex flex-col items-end gap-0.5">
                                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                                      {pair.score.toFixed(1)}
                                    </span>
                                    <div className="w-12 h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                      <div
                                        className="h-full rounded-full"
                                        style={{ width: `${Math.max(10, Math.min(100, pair.score))}%`, backgroundColor: palette.accent }}
                                      />
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Selected Pair Detailed Inspector */}
                {selectedPair && (
                  <section className="surface-card p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-baseline gap-3">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          Pair #{selectedPair.rank} Breakdown
                        </h2>
                        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          {selectedPair.productSize} bp · Amplicon Tm {selectedPair.ampliconTm.toFixed(1)} °C · Optimal Ta {selectedPair.optimalTa.toFixed(1)} °C
                          {selectedPair.cpgsInAmplicon > 0 ? ` · ${selectedPair.cpgsInAmplicon} CpGs` : ''}
                        </span>
                        {selectedPair.frameNote && (
                          <span className="text-xs font-medium" style={{ color: palette.orf }}>
                            {selectedPair.frameNote}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSavePair(selectedPair)}
                          disabled={isSelectedSaved}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:text-emerald-600 rounded-lg whitespace-nowrap shrink-0"
                        >
                          {isSelectedSaved || copiedKey === `save-${selectedPair.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              Saved
                            </>
                          ) : (
                            <>
                              <Bookmark className="w-3.5 h-3.5" />
                              Save Pair
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDimerPrefill({
                              fwd: selectedPair.forward.seq,
                              rev: selectedPair.reverse?.seq ?? '',
                            });
                            setActiveTab('dimers');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
                          style={{ backgroundColor: palette.fwdSoft, color: palette.fwd }}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Melt Curves &amp; Dimers
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <OligoSummaryBox
                        label="Forward Primer (5'→3')"
                        primer={selectedPair.forward}
                        color={palette.fwd}
                        enzyme={
                          params.mode === 'standard' && params.fwdOverhang
                            ? enzymes.find((e) => e.name.toLowerCase() === params.fwdOverhang?.toLowerCase()) ?? null
                            : null
                        }
                        copied={copiedKey === 'fwd-order'}
                        onCopy={() => void copyText(selectedPair.forward.fullSeqWithOverhang, 'fwd-order')}
                      />
                      {selectedPair.reverse && (
                        <OligoSummaryBox
                          label="Reverse Primer (5'→3')"
                          primer={selectedPair.reverse}
                          color={palette.rev}
                          enzyme={
                            params.mode === 'standard' && params.revOverhang
                              ? enzymes.find((e) => e.name.toLowerCase() === params.revOverhang?.toLowerCase()) ?? null
                              : null
                          }
                          copied={copiedKey === 'rev-order'}
                          onCopy={() => void copyText(selectedPair.reverse!.fullSeqWithOverhang, 'rev-order')}
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {selectedPair.crossDimer3Prime ? (
                        <DimerAlignmentCard
                          title="Cross-Dimer (3'-Extensible)"
                          dimer={selectedPair.crossDimer3Prime}
                        />
                      ) : (
                        <DimerAlignmentCard
                          title="Self-Dimer (3'-Extensible)"
                          dimer={selectedPair.forward.selfDimer3Prime}
                        />
                      )}
                      {selectedPair.crossDimerAny ? (
                        <DimerAlignmentCard
                          title="Cross-Dimer (Most Stable)"
                          dimer={selectedPair.crossDimerAny}
                          thresholdWarn={-5.0}
                          thresholdCrit={-8.0}
                        />
                      ) : (
                        <DimerAlignmentCard
                          title="Self-Dimer (Most Stable)"
                          dimer={selectedPair.forward.selfDimerAny}
                          thresholdWarn={-5.0}
                          thresholdCrit={-8.0}
                        />
                      )}
                      <HairpinCard title="Fwd Hairpin Structure" hairpin={selectedPair.forward.hairpin} />
                    </div>

                    {/* Benchtop PCR Master Mix Calculator */}
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">PCR Master Mix</span>
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                          Reactions
                          <input
                            type="number"
                            min={1}
                            max={384}
                            value={mixRxns}
                            onChange={(e) => setMixRxns(Math.max(1, Number(e.target.value) || 1))}
                            className="w-16 h-8 px-2 font-mono-tabular bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                          />
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                          Volume (µL)
                          <input
                            type="number"
                            min={10}
                            max={100}
                            step={5}
                            value={mixVol}
                            onChange={(e) => setMixVol(Math.max(10, Number(e.target.value) || 25))}
                            className="w-16 h-8 px-2 font-mono-tabular bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                          />
                        </label>
                        <span className="text-[11px] text-slate-400">Includes 10% overage</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 font-mono-tabular">
                        <MixCell label="2× Master Mix" value={`${((mixVol * 0.5) * mixRxns * 1.1).toFixed(1)} µL`} />
                        <MixCell label="Fwd (10 µM)" value={`${(((mixVol * params.reaction.primer_nM) / 10000) * mixRxns * 1.1).toFixed(1)} µL`} />
                        {selectedPair.reverse && (
                          <MixCell label="Rev (10 µM)" value={`${(((mixVol * params.reaction.primer_nM) / 10000) * mixRxns * 1.1).toFixed(1)} µL`} />
                        )}
                        <MixCell label="Template" value={`${(1 * mixRxns * 1.1).toFixed(1)} µL`} />
                      </div>
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'dimers' && (
          <DimersView
            initialFwd={dimerPrefill.fwd || selectedPair?.forward.seq || ''}
            initialRev={dimerPrefill.rev || selectedPair?.reverse?.seq || ''}
            reaction={params.reaction}
            onChangeReaction={(next) =>
              setParams((prev) => ({ ...prev, reaction: { ...prev.reaction, ...next } }))
            }
          />
        )}

        {activeTab === 'saved' && (
          <SavedView
            records={savedRecords}
            onDelete={(id) => setSavedRecords((prev) => prev.filter((r) => r.id !== id))}
            onUpdateNotes={(id, notes) =>
              setSavedRecords((prev) => prev.map((r) => (r.id === id ? { ...r, notes } : r)))
            }
            onInspectInDimers={(fwd, rev) => {
              setDimerPrefill({ fwd, rev });
              setActiveTab('dimers');
            }}
          />
        )}

        {activeTab === 'rust' && <RustBackendView />}

        {activeTab === 'about' && (
          <AboutView
            palette={palette}
            onOpenPlasmids={() => setPlasmidModalOpen(true)}
          />
        )}
      </main>
      <PlasmidBrowserModal
        open={plasmidModalOpen}
        onClose={() => setPlasmidModalOpen(false)}
        activePlasmidId={activePlasmid?.id ?? null}
        onSelectPlasmid={handleLoadPlasmid}
      />
      <OfflineIndicator />
    </div>
  );
}

function MetricTile({
  label,
  value,
  unit,
  sub,
  accent,
  onClick,
}: {
  label: string;
  value: string;
  unit: string;
  sub: string;
  accent: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold font-mono-tabular tracking-tight" style={{ color: accent }}>
          {value}
        </span>
        <span className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500">{unit}</span>
      </div>
      <div className="mt-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">{sub}</div>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="surface-card px-5 py-4 text-left w-full hover:border-[var(--accent)] transition-colors cursor-pointer"
        title="View CpG island breakdown"
      >
        {inner}
      </button>
    );
  }
  return <div className="surface-card px-5 py-4">{inner}</div>;
}

function MixCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-sans text-[10.5px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{value}</div>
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
    <th className={`px-3.5 py-2.5 font-semibold whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ${active ? 'text-[var(--accent)]' : ''}`}
      >
        {label}
        <span className="text-[10px] opacity-70">{active ? (asc ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  );
}

function OligoSummaryBox({
  label,
  primer,
  color,
  enzyme,
  copied,
  onCopy,
}: {
  label: string;
  primer: PrimerPair['forward'];
  color: string;
  enzyme?: RestrictionEnzyme | null;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700 rounded-lg p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold" style={{ color }}>{label}</span>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline whitespace-nowrap shrink-0"
          style={{ color }}
        >
          {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy order seq'}
        </button>
      </div>
      <div className="font-mono-tabular text-[13px] break-all text-slate-900 dark:text-slate-100 mb-2.5 leading-relaxed">
        {primer.overhangAdded && (
          <span className="text-amber-800 dark:text-amber-200 bg-amber-100/80 dark:bg-amber-900/50 px-1 py-0.5 rounded-xs mr-0.5" title="5' cloning overhang / spacer">
            {primer.overhangAdded}
          </span>
        )}
        <span>{primer.seq}</span>
      </div>
      {enzyme && (
        <div className="mb-2 text-[11px] font-mono-tabular text-amber-700 dark:text-amber-300">
          {enzyme.name}: {enzyme.cutDiagram} · Sticky end {enzyme.stickyEnd} · {enzyme.tempC} °C
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
        <span>Pos {primer.start}–{primer.end}</span>
        <span>Len {primer.length} nt</span>
        <span>Tm {primer.tm.toFixed(2)} °C</span>
        <span>GC {primer.gcPct.toFixed(1)}%</span>
        <span>ΔH {primer.dH.toFixed(1)}</span>
        <span>3&apos; ΔG {primer.endStabilityDg.toFixed(2)}</span>
      </div>
    </div>
  );
}
