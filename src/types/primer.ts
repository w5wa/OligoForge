export type PcrMode = 'standard' | 'realtime' | 'bisulphite' | 'sequencing';

export interface ReactionConditions {
  monovalent_mM: number;
  mg_mM: number;
  dntp_mM: number;
  primer_nM: number;
  dmso_pct: number;
}

export interface RestrictionEnzyme {
  name: string;
  site: string;
  concreteSite: string;
  cutDiagram: string;
  stickyEnd: string;
  overhangType: '5prime' | '3prime' | 'blunt';
  clamp: string;
  overhang: string;
  tempC: number;
  buffer?: string;
}

export type PlasmidFamily = 'cloning' | 'crispr' | 'packaging' | 'reporter' | 'custom';
export type PlasmidTopology = 'circular' | 'linear';
export type PlasmidFeatureType =
  | 'promoter'
  | 'cds'
  | 'reporter'
  | 'resistance'
  | 'origin'
  | 'grna'
  | 'terminator'
  | 'mcs'
  | 'ltr';

export interface PlasmidFeature {
  name: string;
  type: PlasmidFeatureType;
  start: number; // 1-based inclusive
  end: number;   // 1-based inclusive
  strand: 1 | -1;
  note?: string;
}

export interface PlasmidRecord {
  id: string;
  addgeneId?: number;
  name: string;
  family: PlasmidFamily;
  topology: PlasmidTopology;
  lengthBp: number;
  bacterialResistance: string;
  mammalianSelection?: string;
  purpose: string;
  depositor?: string;
  sequence: string;
  sequenceVerified: boolean;
  features: PlasmidFeature[];
  source: 'catalog' | 'addgene-live' | 'genbank-import';
  cachedAt?: string;
  sourceUrl?: string;
}

export interface DigestFragment {
  index: number;
  sizeBp: number;
  start: number;
  end: number;
  leftEnzyme: string;
  rightEnzyme: string;
  leftOverhang: string;
  rightOverhang: string;
  wrapsOrigin: boolean;
}

export interface UniversalPrimerDef {
  id: string;
  name: string;
  direction: 'forward' | 'reverse';
  sequence: string;
  targetNote: string;
}

export interface UniversalPrimerMatch {
  primer: UniversalPrimerDef;
  strand: 1 | -1;
  start: number;
  end: number;
  mismatches: number;
  mismatchPositions: number[]; // 1-based within primer
  tm: number;
  matchedSeq: string;
}

export interface DesignParams {
  mode: PcrMode;
  sequence: string;
  sequenceName?: string;
  genomicSequence?: string;
  reaction: ReactionConditions;
  minLength: number;
  maxLength: number;
  minTm: number;
  maxTm: number;
  maxDeltaTm: number;
  minGc: number;
  maxGc: number;
  minAmplicon: number;
  maxAmplicon: number;
  requireGcClamp3Prime: boolean;
  maxPolyX: number;
  max3PrimeSelfComp: number;
  maxAnyDimerDg: number;
  maxExtensibleDimerDg: number;
  maxHairpinDg: number;
  targetStart?: number;
  targetEnd?: number;
  // Standard cloning overhangs
  detectOrf: boolean;
  fwdOverhang?: string;
  revOverhang?: string;
  keepInFrame: boolean;
  // Real-Time QPCR
  junctions: number[];
  requireSpanJunction: boolean;
  minFlankEachSide: number;
  // Bisulphite
  bisulphiteStrand: 'sense' | 'antisense';
  requireConverted3Prime: boolean;
  maxCpgInPrimer: number;
  excludeRepeats: boolean;
  // Sequencing
  seqSpacing: number;
  seqBidirectional: boolean;
  // Output limit
  maxResults: number;
}

export interface DimerAlignment {
  dg37: number;
  extensible: boolean;
  matchCount: number;
  overlap: number;
  topLine: string;
  bondLine: string;
  bottomLine: string;
  description: string;
}

export interface HairpinResult {
  dg37: number;
  stemLength: number;
  loopLength: number;
  stem5: string;
  loop: string;
  stem3: string;
  startIndex: number;
}

export interface PrimerMetrics {
  seq: string;
  fullSeqWithOverhang: string;
  overhangAdded: string;
  length: number;
  start: number;
  end: number;
  strand: 'F' | 'R';
  tm: number;
  tmWallace: number;
  tmBasic: number;
  tmNoDmso: number;
  gcPct: number;
  dH: number;
  dS: number;
  dG37: number;
  endStabilityDg: number;
  gcClamp3Prime: boolean;
  cpgCount: number;
  convertedC3Prime: boolean;
  convertedCCount: number;
  spansJunction?: number;
  maxPolyX: number;
  selfDimerAny: DimerAlignment;
  selfDimer3Prime: DimerAlignment;
  hairpin: HairpinResult;
  warnings: string[];
}

export interface PrimerPair {
  id: string;
  rank: number;
  mode: PcrMode;
  forward: PrimerMetrics;
  reverse?: PrimerMetrics;
  productSize: number;
  ampliconTm: number;
  ampliconGc: number;
  deltaTm: number;
  optimalTa: number;
  crossDimerAny?: DimerAlignment;
  crossDimer3Prime?: DimerAlignment;
  cpgsInAmplicon: number;
  spansJunction?: number;
  inFrameVerified?: boolean;
  frameNote?: string;
  score: number;
  flags: string[];
}

export interface OrfFeature {
  start: number;
  end: number;
  frame: 1 | 2 | 3;
  lengthBp: number;
  lengthAa: number;
}

export interface CpgIsland {
  start: number;
  end: number;
  length: number;
  gcPct: number;
  obsExp: number;
  cpgCount: number;
  cCount: number;
  gCount: number;
  expectedCpg: number;
  cpgDensityPer100bp: number;
  nonCpgC: number;
  passesTakaiJones: boolean;
}

export interface ExonAlignment {
  exonNumber: number;
  cdnaStart: number;
  cdnaEnd: number;
  genomicStart: number;
  genomicEnd: number;
  length: number;
  intronSizeAfter?: number;
}

export interface SequenceAnalysis {
  name: string;
  cleanSequence: string;
  convertedSequence?: string;
  length: number;
  gcPct: number;
  baseCounts: { A: number; C: number; G: number; T: number; N: number };
  orfs: OrfFeature[];
  cpgIslands: CpgIsland[];
  cpgSites: number[];
  nonCpgCSites: number[];
  junctions: number[];
  exons: ExonAlignment[];
  gcProfile: { pos: number; gc: number }[];
}

export interface DesignResponse {
  analysis: SequenceAnalysis;
  pairs: PrimerPair[];
  naEq_mM: number;
  freeMg_mM: number;
  stats: {
    elapsedMs: number;
    fwdCandidates: number;
    revCandidates: number;
    pairsEvaluated: number;
    pairsPassed: number;
    engine: string;
  };
}

export interface StandaloneAnalysisResponse {
  forward: PrimerMetrics;
  reverse?: PrimerMetrics;
  crossDimerAny?: DimerAlignment;
  crossDimer3Prime?: DimerAlignment;
  deltaTm?: number;
  optimalTa?: number;
  naEq_mM: number;
  freeMg_mM: number;
  meltCurve: { temp: number; fwdFraction: number; revFraction?: number }[];
  mgSensitivity: { mg: number; fwdTm: number; revTm?: number }[];
  dmsoSensitivity: { dmso: number; fwdTm: number; revTm?: number }[];
  elapsedMs: number;
}

export interface SavedPrimerRecord {
  id: string;
  savedAt: string;
  label: string;
  notes: string;
  mode: PcrMode;
  sequenceName: string;
  pair: PrimerPair;
}
