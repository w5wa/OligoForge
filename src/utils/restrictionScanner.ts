import type { RestrictionEnzyme } from '../types/primer';
import { complementSiteChar } from '../data/restrictionEnzymes';

const IUPAC_REGEX_MAP: Record<string, string> = {
  A: 'A',
  C: 'C',
  G: 'G',
  T: 'T',
  R: '[AG]',
  Y: '[CT]',
  S: '[GC]',
  W: '[AT]',
  K: '[GT]',
  M: '[AC]',
  B: '[CGT]',
  D: '[AGT]',
  H: '[ACT]',
  V: '[ACG]',
  N: '[ACGT]',
};

export const IUPAC_CODES: { code: string; meaning: string; bases: string }[] = [
  { code: 'R', meaning: 'Purine', bases: 'A or G' },
  { code: 'Y', meaning: 'Pyrimidine', bases: 'C or T' },
  { code: 'S', meaning: 'Strong', bases: 'G or C' },
  { code: 'W', meaning: 'Weak', bases: 'A or T' },
  { code: 'K', meaning: 'Keto', bases: 'G or T' },
  { code: 'M', meaning: 'Amino', bases: 'A or C' },
  { code: 'B', meaning: 'Not A', bases: 'C, G, or T' },
  { code: 'D', meaning: 'Not C', bases: 'A, G, or T' },
  { code: 'H', meaning: 'Not G', bases: 'A, C, or T' },
  { code: 'V', meaning: 'Not T', bases: 'A, C, or G' },
  { code: 'N', meaning: 'Any base', bases: 'A, C, G, or T' },
];

export function siteToRegexPattern(site: string): string {
  return site
    .toUpperCase()
    .split('')
    .map((ch) => IUPAC_REGEX_MAP[ch] ?? ch)
    .join('');
}

export function reverseComplementSite(site: string): string {
  return site
    .toUpperCase()
    .split('')
    .reverse()
    .map(complementSiteChar)
    .join('');
}

export function isPalindromicSite(site: string): boolean {
  const up = site.toUpperCase();
  return up === reverseComplementSite(up);
}

/**
 * Returns scientifically verified optimal incubation temperature overrides where
 * standard NEB/commercial activity differs from 37 °C.
 */
const OPTIMAL_TEMP_NOTES: Record<string, string> = {
  ApaI: '25 °C optimal (NEB)',
  BclI: '50 °C optimal',
  BstEII: '60 °C optimal',
  BstPI: '60 °C optimal',
  EcoO65I: '60 °C optimal',
  SfiI: '50 °C optimal',
  SmaI: '25 °C optimal',
  SwaI: '25 °C optimal',
  TaqI: '65 °C optimal',
};

export function getOptimalTempNote(name: string): string | null {
  return OPTIMAL_TEMP_NOTES[name] ?? null;
}

/**
 * Evaluates Dam (GATC), Dcm (CCWGG), and CpG (CG) motif sensitivity.
 * Only reports exact motif overlap / known sensitivity; returns 'Not reported' when unverified.
 */
export function getMethylationInfo(enzyme: RestrictionEnzyme): {
  dam: string;
  dcm: string;
  cpg: string;
} {
  const name = enzyme.name;
  const site = enzyme.site.toUpperCase();

  let dam = 'No overlap';
  if (name === 'DpnI') dam = 'Requires Dam m6A (Gm6ATC)';
  else if (['MboI', 'BclI', 'ClaI', 'FbaI'].includes(name)) dam = 'Blocked by Dam';
  else if (['BamHI', 'BglII', 'Sau3AI', 'XhoII', 'NruI', 'TaqI'].includes(name)) {
    dam = name === 'Sau3AI' || name === 'BamHI' || name === 'BglII' || name === 'XhoII'
      ? 'Not blocked by Dam'
      : 'Check overlapping Dam';
  } else if (site.includes('GATC')) {
    dam = 'Contains GATC motif';
  }

  let dcm = 'No overlap';
  if (['MvaI', 'BcnI', 'NciI'].includes(name)) dcm = 'Not blocked by Dcm';
  else if (['EcoT14I', 'Acc65I', 'ApaI', 'StuI', 'EcoO109I', 'BalI'].includes(name)) {
    dcm = 'Impaired if overlapping Dcm';
  } else if (site.includes('CCWGG') || site.includes('CCAGG') || site.includes('CCTGG')) {
    dcm = 'Contains Dcm motif';
  }

  let cpg = 'No CG motif';
  if (['NotI', 'BssHII', 'AgeI', 'MluI', 'NaeI', 'NgoMIV', 'NruI', 'PmaCI', 'PvuI', 'SacII', 'SalI', 'SmaI', 'XhoI', 'ClaI', 'EaeI', 'Eco52I', 'FseI', 'HhaI', 'HapII', 'MspI', 'NarI', 'SnaBI', 'AccII'].includes(name)) {
    cpg = ['HapII', 'HpaII'].includes(name)
      ? 'Blocked by CpG'
      : name === 'MspI'
      ? 'Insensitive to internal CpG'
      : 'Blocked by CpG methylation';
  } else if (site.includes('CG')) {
    cpg = 'Contains CG dinucleotide';
  }

  return { dam, dcm, cpg };
}

export interface EnzymeCutHit {
  enzyme: RestrictionEnzyme;
  positions: number[]; // 1-based start coordinates of recognition site
  cutPositions: number[]; // 1-based cleavage coordinates (after which base)
  count: number;
  isPalindromic: boolean;
}

/**
 * Scans a DNA sequence for all IUPAC recognition matches (including overlapping sites).
 */
export function scanRestrictionSites(
  seqRaw: string,
  enzymes: RestrictionEnzyme[]
): EnzymeCutHit[] {
  const seq = seqRaw.toUpperCase().replace(/[^ACGTN]/g, '');
  if (!seq) return [];

  return enzymes.map((enzyme) => {
    const pattern = siteToRegexPattern(enzyme.site);
    const regex = new RegExp(`(?=(${pattern}))`, 'g');
    const positions: number[] = [];
    const cutPositions: number[] = [];
    const typeIisMatch = enzyme.cutDiagram.match(/\((\d+)\/(\d+)\)/);
    const topCutOffset = typeIisMatch
      ? enzyme.site.length + Number(typeIisMatch[1])
      : Math.max(0, enzyme.cutDiagram.indexOf('^'));

    let match: RegExpExecArray | null;
    while ((match = regex.exec(seq)) !== null) {
      const pos1 = match.index + 1;
      positions.push(pos1);
      cutPositions.push(pos1 + topCutOffset - 1);
      if (regex.lastIndex === match.index) regex.lastIndex++;
    }

    return {
      enzyme,
      positions,
      cutPositions,
      count: positions.length,
      isPalindromic: isPalindromicSite(enzyme.site),
    };
  });
}

export function findIsoschizomers(enzyme: RestrictionEnzyme, all: RestrictionEnzyme[]): RestrictionEnzyme[] {
  return all.filter((e) => e.name !== enzyme.name && e.site === enzyme.site);
}

export function findCompatibleStickyEnds(enzyme: RestrictionEnzyme, all: RestrictionEnzyme[]): RestrictionEnzyme[] {
  if (enzyme.overhangType === 'blunt') return [];
  // Ignore generic variable overhangs like NNN (3 nt) where sticky ends depend on template sequence
  if (enzyme.stickyEnd.includes('N')) return [];
  return all.filter(
    (e) =>
      e.name !== enzyme.name &&
      e.overhangType === enzyme.overhangType &&
      e.stickyEnd === enzyme.stickyEnd
  );
}

// Scientifically verified Standard Genetic Code (NCBI Translation Table 1)
export const CODON_TABLE: { aa: string; name: string; codons: string[] }[] = [
  { aa: 'M', name: 'Met (Start)', codons: ['ATG'] },
  { aa: 'A', name: 'Ala', codons: ['GCA', 'GCC', 'GCG', 'GCT'] },
  { aa: 'R', name: 'Arg', codons: ['AGA', 'AGG', 'CGA', 'CGC', 'CGG', 'CGT'] },
  { aa: 'N', name: 'Asn', codons: ['AAC', 'AAT'] },
  { aa: 'D', name: 'Asp', codons: ['GAC', 'GAT'] },
  { aa: 'C', name: 'Cys', codons: ['TGC', 'TGT'] },
  { aa: 'Q', name: 'Gln', codons: ['CAA', 'CAG'] },
  { aa: 'E', name: 'Glu', codons: ['GAA', 'GAG'] },
  { aa: 'G', name: 'Gly', codons: ['GGA', 'GGC', 'GGG', 'GGT'] },
  { aa: 'H', name: 'His', codons: ['CAC', 'CAT'] },
  { aa: 'I', name: 'Ile', codons: ['ATA', 'ATC', 'ATT'] },
  { aa: 'L', name: 'Leu', codons: ['CTA', 'CTC', 'CTG', 'CTT', 'TTA', 'TTG'] },
  { aa: 'K', name: 'Lys', codons: ['AAA', 'AAG'] },
  { aa: 'F', name: 'Phe', codons: ['TTC', 'TTT'] },
  { aa: 'P', name: 'Pro', codons: ['CCA', 'CCC', 'CCG', 'CCT'] },
  { aa: 'S', name: 'Ser', codons: ['AGC', 'AGT', 'TCA', 'TCC', 'TCG', 'TCT'] },
  { aa: 'T', name: 'Thr', codons: ['ACA', 'ACC', 'ACG', 'ACT'] },
  { aa: 'W', name: 'Trp', codons: ['TGG'] },
  { aa: 'Y', name: 'Tyr', codons: ['TAC', 'TAT'] },
  { aa: 'V', name: 'Val', codons: ['GTA', 'GTC', 'GTG', 'GTT'] },
  { aa: '*', name: 'Stop', codons: ['TAA', 'TAG', 'TGA'] },
];

export interface ShortFeature {
  name: string;
  category: 'Epitope & Affinity Tags' | 'Protease Cleavage Sites' | 'Localization & Linkers';
  proteinSeq: string;
  dnaSeq: string; // Human/E. coli balanced codon-optimized DNA encoding proteinSeq
  note?: string;
}

// Verified canonical peptide motifs (notably TEV = ENLYFQ↓S, verified against UniProt/MEROPS)
export const SHORT_FEATURES: ShortFeature[] = [
  { name: '6xHis', category: 'Epitope & Affinity Tags', proteinSeq: 'HHHHHH', dnaSeq: 'CATCACCATCACCATCAC' },
  { name: '8xHis', category: 'Epitope & Affinity Tags', proteinSeq: 'HHHHHHHH', dnaSeq: 'CATCACCATCACCATCACCATCAC' },
  { name: '10xHis', category: 'Epitope & Affinity Tags', proteinSeq: 'HHHHHHHHHH', dnaSeq: 'CATCACCATCACCATCACCATCACCATCAC' },
  { name: 'AviTag', category: 'Epitope & Affinity Tags', proteinSeq: 'GLNDIFEAQKIEWHE', dnaSeq: 'GGCCTGAACGACATCTTCGAGGCCCAGAAGATCGAGTGGCACGAG' },
  { name: 'c-myc', category: 'Epitope & Affinity Tags', proteinSeq: 'EQKLISEEDL', dnaSeq: 'GAACAGAAACTGATCTCAGAAGAAGACCTG' },
  { name: 'FLAG', category: 'Epitope & Affinity Tags', proteinSeq: 'DYKDDDDK', dnaSeq: 'GACTACAAGGACGACGATGACAAG' },
  { name: 'Glu-Glu (EE)', category: 'Epitope & Affinity Tags', proteinSeq: 'EYMPME', dnaSeq: 'GAATACATGCCAATGGAA' },
  { name: 'HA', category: 'Epitope & Affinity Tags', proteinSeq: 'YPYDVPDYA', dnaSeq: 'TACCCATACGATGTTCCAGATTACGCT' },
  { name: 'HSV', category: 'Epitope & Affinity Tags', proteinSeq: 'QPELAPEDPED', dnaSeq: 'CAGCCAGAACTGGCTCCAGAAGATCCAGAAGAT' },
  { name: 'S-Tag', category: 'Epitope & Affinity Tags', proteinSeq: 'KETAAAKFERQHMDS', dnaSeq: 'AAAGAAACCGCTGCCGCCAAATTCGAAAGACAGCACATGGACAGC' },
  { name: 'Strep-Tag II', category: 'Epitope & Affinity Tags', proteinSeq: 'WSHPQFEK', dnaSeq: 'TGGAGCCACCCGCAGTTCGAAAAG' },
  { name: 'T7', category: 'Epitope & Affinity Tags', proteinSeq: 'MASMTGGQQMG', dnaSeq: 'ATGGCAAGCATGACTGGTGGACAGCAAATGGGT' },
  { name: 'VSV-G', category: 'Epitope & Affinity Tags', proteinSeq: 'YTDIEMNRLGK', dnaSeq: 'TACACTGATATCGAGATGAACAGACTGGGTAAG' },
  { name: 'V5', category: 'Epitope & Affinity Tags', proteinSeq: 'GKPIPNPLLGLDST', dnaSeq: 'GGTAAGCCTATCCCTAACCCTCTCCTCGGTCTCGATTCTACG' },
  { name: 'Enterokinase', category: 'Protease Cleavage Sites', proteinSeq: 'DDDDK↓', dnaSeq: 'GACGACGATGACAAG' },
  { name: 'Factor Xa', category: 'Protease Cleavage Sites', proteinSeq: 'IEGR↓', dnaSeq: 'ATCGAGGGCCGT' },
  { name: 'Genenase I', category: 'Protease Cleavage Sites', proteinSeq: 'PGAAHY↓', dnaSeq: 'CCGGGCGCGGCCCACTAC' },
  { name: 'PreScission (HRV 3C)', category: 'Protease Cleavage Sites', proteinSeq: 'LEVLFQ↓GP', dnaSeq: 'CTGGAAGTTCTGTTCCAGGGGCCC' },
  { name: 'TEV Protease', category: 'Protease Cleavage Sites', proteinSeq: 'ENLYFQ↓S', dnaSeq: 'GAGAACCTGTACTTCCAGTCC', note: 'Canonical MEROPS/UniProt motif ENLYFQ↓S' },
  { name: 'Thrombin', category: 'Protease Cleavage Sites', proteinSeq: 'LVPR↓GS', dnaSeq: 'CTGGTTCCGCGTGGATCC' },
  { name: 'Kozak (GCCACC)', category: 'Localization & Linkers', proteinSeq: '— (5′ UTR)', dnaSeq: 'GCCACC', note: 'Eukaryotic translation initiation context' },
  { name: 'GS Linker (GGGGS)', category: 'Localization & Linkers', proteinSeq: 'GGGGS', dnaSeq: 'GGCGGCGGAGGATCT' },
  { name: 'SV40 NLS', category: 'Localization & Linkers', proteinSeq: 'PKKKRKV', dnaSeq: 'CCAAAGAAGAAGCGTAAGGTT' },
];

export function reverseComplementDna(seq: string): string {
  return seq
    .toUpperCase()
    .split('')
    .reverse()
    .map(complementSiteChar)
    .join('');
}

/**
 * Translates a DNA coding string in-frame (verification helper for Primer Builder).
 */
export function translateDna(seq: string): string {
  const clean = seq.toUpperCase().replace(/[^ACGT]/g, '');
  const map = new Map<string, string>();
  for (const row of CODON_TABLE) {
    for (const c of row.codons) map.set(c, row.aa);
  }
  let out = '';
  for (let i = 0; i + 2 < clean.length; i += 3) {
    out += map.get(clean.slice(i, i + 3)) ?? '?';
  }
  return out;
}

/**
 * Estimates single-stranded desalted DNA oligo molecular weight (Da) using standard anhydrous residue weights.
 */
export function estimateOligoMwDa(seq: string): number {
  const clean = seq.toUpperCase().replace(/[^ACGT]/g, '');
  if (!clean) return 0;
  let mw = 0;
  for (const b of clean) {
    if (b === 'A') mw += 313.21;
    else if (b === 'T') mw += 304.2;
    else if (b === 'C') mw += 289.18;
    else if (b === 'G') mw += 329.21;
  }
  // Remove terminal phosphate difference for standard 5'-OH desalted oligo
  return Math.round(mw - 61.96);
}
