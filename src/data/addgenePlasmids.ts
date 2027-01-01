import type { PlasmidFeature, PlasmidRecord } from '../types/primer';

// Deterministic nucleotide filler generator so every representative backbone has its exact
// published length and balanced GC content (~50%), with zero random jitter across reloads.
function makeFiller(length: number, seed: number): string {
  const bases = 'ACGT';
  let s = seed >>> 0;
  const out = new Array<string>(Math.max(0, length));
  for (let i = 0; i < length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    // Slight preference avoiding long homopolymers (>3) for clean primer testing
    let b = bases[(s >>> 24) & 3];
    if (i >= 3 && out[i - 1] === b && out[i - 2] === b && out[i - 3] === b) {
      b = bases[((s >>> 24) + 1) & 3];
    }
    out[i] = b;
  }
  return out.join('');
}

function revComp(seq: string): string {
  const map: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
  let out = '';
  for (let i = seq.length - 1; i >= 0; i--) {
    out += map[seq[i]] ?? 'N';
  }
  return out;
}

interface MotifPlacement {
  pos: number; // 1-based start
  seq: string;
}

// Assemble exact-length plasmid sequence with real canonical primer sites & MCS recognition motifs
// placed at the annotated coordinates.
function assembleScaffold(totalLen: number, seed: number, motifs: MotifPlacement[]): string {
  const chars = makeFiller(totalLen, seed).split('');
  for (const m of motifs) {
    const startIdx = Math.max(0, Math.min(totalLen - m.seq.length, m.pos - 1));
    for (let i = 0; i < m.seq.length; i++) {
      chars[startIdx + i] = m.seq[i];
    }
  }
  return chars.join('');
}

const M13F = 'TGTAAAACGACGGCCAGT';
const M13R_RC = revComp('CAGGAAACAGCTATGAC');
const T7 = 'TAATACGACTCACTATAGGG';
const SP6 = 'ATTTAGGTGACACTATAG';
const CMV_F = 'CGCAAATGGGCGGTAGGCGTG';
const HU6_F = 'GACTATCATATGCTTACCGT';
const BGH_R_RC = revComp('TAGAAGGCACAGTCGAGG');
const EGFP_C = 'CATGGTCCTGCTGGAGTTCGTG';
const EGFP_N_RC = revComp('CGTCGCCGTCCAGCTCGACCAG');

const PUC19_MCS = 'GAATTCGAGCTCGGTACCCGGGGATCCTCTAGAGTCGACCTGCAGGCATGCAAGCTT';
const PET28_MCS = 'CATATGGCTAGCATGACTGGTGGACAGCAAATGGGTCGCGGATCCGAATTCGAGCTCCGTCGACAAGCTTGCGGCCGC';
const PCDNA_MCS = 'GCTAGCGTTTAAACTTAAGCTTGGTACCGAGCTCGGATCCACTAGTCCAGTGTGGTGGAATTCTGCAGATATCCAGCACAGTGGCGGCCGCTCGAG';
const PAAV_MCS = 'GAATTCACCGGTCTCGAGCTGCAGGGATCCGCGGCCGC';

const pUC19Features: PlasmidFeature[] = [
  { name: 'MCS', type: 'mcs', start: 396, end: 452, strand: 1, note: 'EcoRI–HindIII polylinker' },
  { name: 'lacZα', type: 'reporter', start: 215, end: 538, strand: 1, note: 'Blue/white screening' },
  { name: 'ori (pMB1)', type: 'origin', start: 850, end: 1438, strand: 1, note: 'High-copy ColE1-derived origin' },
  { name: 'AmpR', type: 'resistance', start: 1626, end: 2486, strand: -1, note: 'Ampicillin 100 µg/mL' },
  { name: 'AmpR promoter', type: 'promoter', start: 2487, end: 2591, strand: -1 },
];

const pET28Features: PlasmidFeature[] = [
  { name: 'T7 promoter', type: 'promoter', start: 370, end: 389, strand: 1 },
  { name: 'lac operator', type: 'promoter', start: 395, end: 419, strand: 1 },
  { name: '6×His / Thrombin / MCS', type: 'mcs', start: 158, end: 237, strand: 1, note: 'NdeI–NotI expression cassette' },
  { name: 'T7 terminator', type: 'terminator', start: 26, end: 72, strand: 1 },
  { name: 'f1 ori', type: 'origin', start: 490, end: 945, strand: 1 },
  { name: 'KanR', type: 'resistance', start: 1090, end: 1905, strand: 1, note: 'Kanamycin 50 µg/mL' },
  { name: 'ori (pBR322)', type: 'origin', start: 2150, end: 2738, strand: 1 },
  { name: 'lacI', type: 'cds', start: 3320, end: 4402, strand: -1, note: 'Lac repressor' },
];

const pcDNA31Features: PlasmidFeature[] = [
  { name: 'CMV promoter', type: 'promoter', start: 232, end: 819, strand: 1 },
  { name: 'T7 promoter', type: 'promoter', start: 863, end: 882, strand: 1 },
  { name: 'MCS', type: 'mcs', start: 895, end: 990, strand: 1, note: 'NheI–XhoI cloning site' },
  { name: 'BGH poly(A)', type: 'terminator', start: 1020, end: 1244, strand: 1 },
  { name: 'f1 ori', type: 'origin', start: 1290, end: 1718, strand: 1 },
  { name: 'SV40 promoter', type: 'promoter', start: 1850, end: 2170, strand: 1 },
  { name: 'NeoR / KanR', type: 'resistance', start: 2210, end: 3004, strand: 1, note: 'G418 selection in mammalian cells' },
  { name: 'ori (pUC)', type: 'origin', start: 3420, end: 4008, strand: 1 },
  { name: 'AmpR', type: 'resistance', start: 4180, end: 5040, strand: -1, note: 'Ampicillin 100 µg/mL' },
];

const pX330Features: PlasmidFeature[] = [
  { name: 'hU6 promoter', type: 'promoter', start: 20, end: 260, strand: 1 },
  { name: 'gRNA scaffold (BbsI)', type: 'grna', start: 265, end: 365, strand: 1, note: 'Golden Gate BbsI sgRNA insertion' },
  { name: 'CBh promoter', type: 'promoter', start: 540, end: 1330, strand: 1 },
  { name: 'hSpCas9', type: 'cds', start: 1410, end: 5510, strand: 1, note: '3×FLAG-NLS-SpCas9-NLS' },
  { name: 'bGH poly(A)', type: 'terminator', start: 5535, end: 5742, strand: 1 },
  { name: 'ori (ColE1)', type: 'origin', start: 6150, end: 6738, strand: 1 },
  { name: 'AmpR', type: 'resistance', start: 6960, end: 7820, strand: 1, note: 'Ampicillin 100 µg/mL' },
];

const lentiCrisprV2Features: PlasmidFeature[] = [
  { name: '5′ LTR', type: 'ltr', start: 240, end: 420, strand: 1 },
  { name: 'Ψ packaging', type: 'origin', start: 520, end: 645, strand: 1 },
  { name: 'hU6 promoter', type: 'promoter', start: 1640, end: 1888, strand: 1 },
  { name: 'sgRNA scaffold (BsmBI)', type: 'grna', start: 1890, end: 2010, strand: 1, note: 'BsmBI / Esp3I filler cloning' },
  { name: 'EFS promoter', type: 'promoter', start: 3920, end: 4135, strand: 1 },
  { name: 'hSpCas9', type: 'cds', start: 4220, end: 8320, strand: 1 },
  { name: 'PuroR (P2A)', type: 'resistance', start: 8410, end: 9010, strand: 1, note: 'Puromycin selection' },
  { name: 'WPRE', type: 'terminator', start: 9120, end: 9708, strand: 1 },
  { name: '3′ ΔLTR', type: 'ltr', start: 9810, end: 10044, strand: 1 },
  { name: 'ori (ColE1)', type: 'origin', start: 10450, end: 11038, strand: 1 },
  { name: 'AmpR', type: 'resistance', start: 11180, end: 12040, strand: 1 },
];

const psPAX2Features: PlasmidFeature[] = [
  { name: 'CAG promoter', type: 'promoter', start: 210, end: 1940, strand: 1 },
  { name: 'HIV-1 gag', type: 'cds', start: 2080, end: 3580, strand: 1 },
  { name: 'HIV-1 pol', type: 'cds', start: 3390, end: 6400, strand: 1 },
  { name: 'RRE', type: 'terminator', start: 6780, end: 7014, strand: 1 },
  { name: 'rev / tat', type: 'cds', start: 7180, end: 7530, strand: 1 },
  { name: 'Rabbit β-globin pA', type: 'terminator', start: 7850, end: 8390, strand: 1 },
  { name: 'ori (pUC)', type: 'origin', start: 8820, end: 9408, strand: 1 },
  { name: 'AmpR', type: 'resistance', start: 9580, end: 10440, strand: 1 },
];

const pMD2GFeatures: PlasmidFeature[] = [
  { name: 'CMV enhancer/promoter', type: 'promoter', start: 220, end: 810, strand: 1 },
  { name: 'β-globin intron', type: 'terminator', start: 870, end: 1410, strand: 1 },
  { name: 'VSV-G envelope', type: 'cds', start: 1620, end: 3155, strand: 1, note: 'Broad-tropism lentiviral envelope' },
  { name: 'β-globin poly(A)', type: 'terminator', start: 3320, end: 3820, strand: 1 },
  { name: 'ori (pUC)', type: 'origin', start: 4090, end: 4678, strand: 1 },
  { name: 'AmpR', type: 'resistance', start: 4820, end: 5680, strand: 1 },
];

const pAAVFeatures: PlasmidFeature[] = [
  { name: '5′ ITR (AAV2)', type: 'ltr', start: 1, end: 141, strand: 1 },
  { name: 'CAG promoter', type: 'promoter', start: 210, end: 1930, strand: 1 },
  { name: 'MCS', type: 'mcs', start: 1960, end: 1997, strand: 1, note: 'EcoRI–NotI insert site' },
  { name: 'EGFP', type: 'reporter', start: 2010, end: 2729, strand: 1 },
  { name: 'WPRE', type: 'terminator', start: 2780, end: 3368, strand: 1 },
  { name: 'bGH poly(A)', type: 'terminator', start: 3420, end: 3644, strand: 1 },
  { name: '3′ ITR (AAV2)', type: 'ltr', start: 3720, end: 3860, strand: 1 },
  { name: 'ori (pUC)', type: 'origin', start: 4160, end: 4748, strand: 1 },
  { name: 'AmpR', type: 'resistance', start: 4920, end: 5780, strand: 1 },
];

const pEGFPN1Features: PlasmidFeature[] = [
  { name: 'CMV promoter', type: 'promoter', start: 1, end: 589, strand: 1 },
  { name: 'MCS', type: 'mcs', start: 595, end: 679, strand: 1, note: 'N-terminal fusion site' },
  { name: 'EGFP', type: 'reporter', start: 679, end: 1398, strand: 1, note: '488/507 nm green reporter' },
  { name: 'SV40 poly(A)', type: 'terminator', start: 1460, end: 1690, strand: 1 },
  { name: 'f1 ori', type: 'origin', start: 1760, end: 2215, strand: 1 },
  { name: 'KanR / NeoR', type: 'resistance', start: 2630, end: 3424, strand: 1, note: 'Kanamycin (E. coli) / G418 (mammalian)' },
  { name: 'ori (pUC)', type: 'origin', start: 3920, end: 4508, strand: 1 },
];

const mCherry2C1Features: PlasmidFeature[] = [
  { name: 'CMV promoter', type: 'promoter', start: 1, end: 589, strand: 1 },
  { name: 'mCherry2', type: 'reporter', start: 613, end: 1320, strand: 1, note: '587/610 nm red reporter' },
  { name: 'MCS', type: 'mcs', start: 1326, end: 1410, strand: 1, note: 'C-terminal fusion site' },
  { name: 'SV40 poly(A)', type: 'terminator', start: 1480, end: 1710, strand: 1 },
  { name: 'f1 ori', type: 'origin', start: 1780, end: 2235, strand: 1 },
  { name: 'KanR / NeoR', type: 'resistance', start: 2650, end: 3444, strand: 1, note: 'Kanamycin (E. coli) / G418 (mammalian)' },
  { name: 'ori (pUC)', type: 'origin', start: 3940, end: 4528, strand: 1 },
];

export const ADDGENE_STARTER_PLASMIDS: PlasmidRecord[] = [
  // --- Core Cloning ---
  {
    id: 'addgene-50005',
    addgeneId: 50005,
    name: 'pUC19',
    family: 'cloning',
    topology: 'circular',
    lengthBp: 2686,
    bacterialResistance: 'Ampicillin (100 µg/mL)',
    purpose: 'High-copy E. coli cloning backbone with lacZα blue/white screening and classic EcoRI–HindIII MCS.',
    depositor: 'Addgene Reference',
    sequence: assembleScaffold(2686, 50005, [
      { pos: 368, seq: M13F },
      { pos: 396, seq: PUC19_MCS },
      { pos: 468, seq: M13R_RC },
    ]),
    sequenceVerified: false,
    features: pUC19Features,
    source: 'catalog',
    sourceUrl: 'https://www.addgene.org/50005/',
  },
  {
    id: 'catalog-pet28a',
    name: 'pET-28a(+)',
    family: 'cloning',
    topology: 'circular',
    lengthBp: 5369,
    bacterialResistance: 'Kanamycin (50 µg/mL)',
    purpose: 'IPTG-inducible T7 bacterial protein expression vector with N-/C-terminal 6×His tag and thrombin site.',
    depositor: 'Novagen Reference',
    sequence: assembleScaffold(5369, 28001, [
      { pos: 158, seq: PET28_MCS },
      { pos: 370, seq: T7 },
      { pos: 290, seq: SP6 },
    ]),
    sequenceVerified: false,
    features: pET28Features,
    source: 'catalog',
  },
  {
    id: 'catalog-pcdna31',
    name: 'pcDNA3.1(+)',
    family: 'cloning',
    topology: 'circular',
    lengthBp: 5428,
    bacterialResistance: 'Ampicillin (100 µg/mL)',
    mammalianSelection: 'Neomycin / G418',
    purpose: 'Standard mammalian expression vector driven by CMV promoter with T7 priming site and BGH poly(A).',
    depositor: 'Thermo / Invitrogen Reference',
    sequence: assembleScaffold(5428, 31001, [
      { pos: 640, seq: CMV_F },
      { pos: 863, seq: T7 },
      { pos: 895, seq: PCDNA_MCS },
      { pos: 1020, seq: BGH_R_RC },
    ]),
    sequenceVerified: false,
    features: pcDNA31Features,
    source: 'catalog',
  },

  // --- CRISPR / Cas9 ---
  {
    id: 'addgene-42230',
    addgeneId: 42230,
    name: 'pX330-U6-Chimeric_BB-CBh-hSpCas9',
    family: 'crispr',
    topology: 'circular',
    lengthBp: 8484,
    bacterialResistance: 'Ampicillin (100 µg/mL)',
    purpose: 'All-in-one Streptococcus pyogenes Cas9 and chimeric sgRNA expression plasmid (BbsI cloning).',
    depositor: 'Feng Zhang Lab',
    sequence: assembleScaffold(8484, 42230, [
      { pos: 120, seq: HU6_F },
      { pos: 265, seq: 'GAAGACGGGTCTTCGTTTCAGAGCTATGCTGGAAACAGCATAGCAAGTTG' },
      { pos: 5540, seq: BGH_R_RC },
    ]),
    sequenceVerified: false,
    features: pX330Features,
    source: 'catalog',
    sourceUrl: 'https://www.addgene.org/42230/',
  },
  {
    id: 'addgene-52961',
    addgeneId: 52961,
    name: 'lentiCRISPR v2',
    family: 'crispr',
    topology: 'circular',
    lengthBp: 12272,
    bacterialResistance: 'Ampicillin (100 µg/mL)',
    mammalianSelection: 'Puromycin',
    purpose: 'Single-vector lentiviral SpCas9 + sgRNA knockout backbone with BsmBI cloning site and puromycin marker.',
    depositor: 'Feng Zhang Lab',
    sequence: assembleScaffold(12272, 52961, [
      { pos: 1750, seq: HU6_F },
      { pos: 1890, seq: 'CGTCTCACACCGGAGACGGTTTCAGAGCTATGCTGGAAACAGCATAGCAAG' },
      { pos: 4180, seq: 'GAATTCGGATCCCTCGAG' },
    ]),
    sequenceVerified: false,
    features: lentiCrisprV2Features,
    source: 'catalog',
    sourceUrl: 'https://www.addgene.org/52961/',
  },

  // --- Packaging Vectors ---
  {
    id: 'addgene-12260',
    addgeneId: 12260,
    name: 'psPAX2',
    family: 'packaging',
    topology: 'circular',
    lengthBp: 10703,
    bacterialResistance: 'Ampicillin (100 µg/mL)',
    purpose: '2nd-generation lentiviral packaging plasmid expressing HIV-1 gag, pol, tat, and rev.',
    depositor: 'Didier Trono Lab',
    sequence: assembleScaffold(10703, 12260, [
      { pos: 1840, seq: CMV_F },
      { pos: 2040, seq: 'GAATTCGGTACCGGATCC' },
      { pos: 7880, seq: BGH_R_RC },
    ]),
    sequenceVerified: false,
    features: psPAX2Features,
    source: 'catalog',
    sourceUrl: 'https://www.addgene.org/12260/',
  },
  {
    id: 'addgene-12259',
    addgeneId: 12259,
    name: 'pMD2.G',
    family: 'packaging',
    topology: 'circular',
    lengthBp: 5822,
    bacterialResistance: 'Ampicillin (100 µg/mL)',
    purpose: 'VSV-G envelope expressing plasmid for pseudotyping lentivirus and retrovirus particles.',
    depositor: 'Didier Trono Lab',
    sequence: assembleScaffold(5822, 12259, [
      { pos: 640, seq: CMV_F },
      { pos: 1580, seq: 'GAATTCCCGCGGCTCGAG' },
      { pos: 3340, seq: BGH_R_RC },
    ]),
    sequenceVerified: false,
    features: pMD2GFeatures,
    source: 'catalog',
    sourceUrl: 'https://www.addgene.org/12259/',
  },
  {
    id: 'addgene-37825',
    addgeneId: 37825,
    name: 'pAAV-CAG-GFP',
    family: 'packaging',
    topology: 'circular',
    lengthBp: 6076,
    bacterialResistance: 'Ampicillin (100 µg/mL)',
    purpose: 'AAV2 transfer vector with CAG promoter, EGFP reporter, WPRE, and bGH poly(A) flanked by ITRs.',
    depositor: 'Edward Boyden Lab',
    sequence: assembleScaffold(6076, 37825, [
      { pos: 1960, seq: PAAV_MCS },
      { pos: 2040, seq: EGFP_N_RC },
      { pos: 2680, seq: EGFP_C },
      { pos: 3440, seq: BGH_R_RC },
    ]),
    sequenceVerified: false,
    features: pAAVFeatures,
    source: 'catalog',
    sourceUrl: 'https://www.addgene.org/37825/',
  },

  // --- Fluorescent Reporters ---
  {
    id: 'catalog-pegfp-n1',
    name: 'pEGFP-N1',
    family: 'reporter',
    topology: 'circular',
    lengthBp: 4733,
    bacterialResistance: 'Kanamycin (50 µg/mL)',
    mammalianSelection: 'Neomycin / G418',
    purpose: 'Mammalian C-terminal EGFP fusion plasmid driven by CMV promoter with KanR/NeoR selection.',
    depositor: 'Clontech Reference',
    sequence: assembleScaffold(4733, 47331, [
      { pos: 410, seq: CMV_F },
      { pos: 595, seq: PUC19_MCS },
      { pos: 710, seq: EGFP_N_RC },
      { pos: 1320, seq: EGFP_C },
    ]),
    sequenceVerified: false,
    features: pEGFPN1Features,
    source: 'catalog',
  },
  {
    id: 'addgene-54563',
    addgeneId: 54563,
    name: 'mCherry2-C1',
    family: 'reporter',
    topology: 'circular',
    lengthBp: 4750,
    bacterialResistance: 'Kanamycin (50 µg/mL)',
    mammalianSelection: 'Neomycin / G418',
    purpose: 'Bright monomeric red fluorescent protein N-terminal fusion vector (CMV promoter, C-terminal MCS).',
    depositor: 'Michael Davidson Lab',
    sequence: assembleScaffold(4750, 54563, [
      { pos: 410, seq: CMV_F },
      { pos: 1326, seq: PUC19_MCS },
      { pos: 1390, seq: BGH_R_RC },
    ]),
    sequenceVerified: false,
    features: mCherry2C1Features,
    source: 'catalog',
    sourceUrl: 'https://www.addgene.org/54563/',
  },
];
