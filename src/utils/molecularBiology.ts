import type {
  DigestFragment,
  PlasmidTopology,
  PrimerPair,
  ReactionConditions,
  RestrictionEnzyme,
  SavedPrimerRecord,
  UniversalPrimerMatch,
} from '../types/primer';
import { UNIVERSAL_SEQUENCING_PRIMERS } from '../data/universalPrimers';
import { scanRestrictionSites } from './restrictionScanner';

// SantaLucia (1998) nearest-neighbor tables for fast client-side universal primer Tm calculation
const NN_DH: Record<string, number> = {
  AA: -7.9, TT: -7.9, AT: -7.2, TA: -7.2, CA: -8.5, TG: -8.5,
  GT: -8.4, AC: -8.4, CT: -7.8, AG: -7.8, GA: -8.2, TC: -8.2,
  CG: -10.6, GC: -9.8, GG: -8.0, CC: -8.0,
};
const NN_DS: Record<string, number> = {
  AA: -22.2, TT: -22.2, AT: -20.4, TA: -21.3, CA: -22.7, TG: -22.7,
  GT: -22.4, AC: -22.4, CT: -21.0, AG: -21.0, GA: -22.2, TC: -22.2,
  CG: -27.2, GC: -24.4, GG: -19.9, CC: -19.9,
};

export function reverseComplement(seq: string): string {
  const map: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G', N: 'N' };
  let out = '';
  for (let i = seq.length - 1; i >= 0; i--) {
    out += map[seq[i]] ?? 'N';
  }
  return out;
}

export function quickSantaLuciaTm(seq: string, reaction?: Partial<ReactionConditions>): number {
  const s = seq.toUpperCase().replace(/[^ACGT]/g, '');
  if (s.length < 6) return 0;
  let dH = 0;
  let dS = 0;
  const termInit = (b: string) => {
    if (b === 'G' || b === 'C') { dH += 0.1; dS += -2.8; }
    else { dH += 2.3; dS += 4.1; }
  };
  termInit(s[0]);
  termInit(s[s.length - 1]);
  for (let i = 0; i < s.length - 1; i++) {
    const di = s.slice(i, i + 2);
    dH += NN_DH[di] ?? -8.0;
    dS += NN_DS[di] ?? -21.0;
  }
  const mono = reaction?.monovalent_mM ?? 50;
  const mg = reaction?.mg_mM ?? 1.5;
  const dntp = reaction?.dntp_mM ?? 0.2;
  const primerNm = reaction?.primer_nM ?? 200;
  const dmso = reaction?.dmso_pct ?? 0;
  const freeMg = Math.max(0, mg - dntp);
  const naEq_mM = Math.max(1, mono + 120 * Math.sqrt(freeMg));
  const naM = naEq_mM / 1000;
  const isSelfComp = s === reverseComplement(s);
  if (isSelfComp) dS += -1.4;
  const dS_salt = dS + 0.368 * (s.length - 1) * Math.log(naM);
  const ct = Math.max(1e-12, primerNm * 1e-9) / (isSelfComp ? 1 : 4);
  const tmNoDmso = (dH * 1000) / (dS_salt + 1.9872 * Math.log(ct)) - 273.15;
  const tm = tmNoDmso - 0.75 * dmso;
  return Math.round(tm * 10) / 10;
}

export interface DigestCutEvent {
  pos: number; // 1-based cut coordinate
  enzyme: RestrictionEnzyme;
}

export function simulateDigest(
  rawSequence: string,
  enzymes: RestrictionEnzyme[],
  selectedNames: string[],
  topology: PlasmidTopology
): { fragments: DigestFragment[]; cuts: DigestCutEvent[]; compatibleEnds: string | null } {
  const seq = rawSequence.toUpperCase().replace(/[^ACGTN]/g, '');
  const len = seq.length;
  if (len === 0) return { fragments: [], cuts: [], compatibleEnds: null };

  const activeEnzymes = enzymes.filter((e) => selectedNames.includes(e.name));
  if (activeEnzymes.length === 0) {
    return {
      fragments: [
        {
          index: 1,
          sizeBp: len,
          start: 1,
          end: len,
          leftEnzyme: topology === 'circular' ? 'Uncut circular' : '5′ end',
          rightEnzyme: topology === 'circular' ? 'Uncut circular' : '3′ end',
          leftOverhang: '—',
          rightOverhang: '—',
          wrapsOrigin: false,
        },
      ],
      cuts: [],
      compatibleEnds: null,
    };
  }

  // Scan linear sequence (plus wrapped junction for circular plasmids so origin-spanning sites are caught)
  const scanTarget = topology === 'circular' && len > 20 ? seq + seq.slice(0, 18) : seq;
  const hits = scanRestrictionSites(scanTarget, activeEnzymes);
  const cutMap = new Map<string, DigestCutEvent>();

  for (const hit of hits) {
    for (const rawPos of hit.positions) {
      const normPos = topology === 'circular' ? ((rawPos - 1) % len) + 1 : rawPos;
      if (normPos >= 1 && normPos <= len) {
        const key = `${hit.enzyme.name}:${normPos}`;
        if (!cutMap.has(key)) cutMap.set(key, { pos: normPos, enzyme: hit.enzyme });
      }
    }
  }

  const cuts = Array.from(cutMap.values()).sort((a, b) => a.pos - b.pos);

  let compatibleEnds: string | null = null;
  if (activeEnzymes.length === 2) {
    const [e1, e2] = activeEnzymes;
    if (e1.overhangType === 'blunt' && e2.overhangType === 'blunt') {
      compatibleEnds = 'Blunt–blunt compatible (non-directional; dephosphorylate vector)';
    } else if (e1.overhangType === e2.overhangType && e1.stickyEnd === e2.stickyEnd && e1.stickyEnd !== 'Blunt') {
      compatibleEnds = `Identical ${e1.stickyEnd} sticky ends (compatible, non-directional)`;
    } else {
      compatibleEnds = 'Non-compatible overhangs (directional cloning — low self-ligation)';
    }
  }

  if (cuts.length === 0) {
    return {
      fragments: [
        {
          index: 1,
          sizeBp: len,
          start: 1,
          end: len,
          leftEnzyme: topology === 'circular' ? 'Uncut circular' : '5′ end',
          rightEnzyme: topology === 'circular' ? 'Uncut circular' : '3′ end',
          leftOverhang: '—',
          rightOverhang: '—',
          wrapsOrigin: false,
        },
      ],
      cuts: [],
      compatibleEnds,
    };
  }

  const fragments: DigestFragment[] = [];
  if (topology === 'circular') {
    for (let i = 0; i < cuts.length; i++) {
      const curr = cuts[i];
      const next = cuts[(i + 1) % cuts.length];
      const wraps = next.pos <= curr.pos;
      const sizeBp = wraps ? len - curr.pos + next.pos : next.pos - curr.pos;
      if (sizeBp > 0) {
        fragments.push({
          index: i + 1,
          sizeBp,
          start: curr.pos,
          end: next.pos,
          leftEnzyme: curr.enzyme.name,
          rightEnzyme: next.enzyme.name,
          leftOverhang: curr.enzyme.stickyEnd,
          rightOverhang: next.enzyme.stickyEnd,
          wrapsOrigin: wraps,
        });
      }
    }
  } else {
    let prevPos = 0;
    let prevName = '5′ end';
    let prevOh = '—';
    cuts.forEach((c, idx) => {
      const sizeBp = c.pos - prevPos;
      if (sizeBp > 0) {
        fragments.push({
          index: idx + 1,
          sizeBp,
          start: prevPos + 1,
          end: c.pos,
          leftEnzyme: prevName,
          rightEnzyme: c.enzyme.name,
          leftOverhang: prevOh,
          rightOverhang: c.enzyme.stickyEnd,
          wrapsOrigin: false,
        });
      }
      prevPos = c.pos;
      prevName = c.enzyme.name;
      prevOh = c.enzyme.stickyEnd;
    });
    if (len - prevPos > 0) {
      fragments.push({
        index: fragments.length + 1,
        sizeBp: len - prevPos,
        start: prevPos + 1,
        end: len,
        leftEnzyme: prevName,
        rightEnzyme: '3′ end',
        leftOverhang: prevOh,
        rightOverhang: '—',
        wrapsOrigin: false,
      });
    }
  }

  return {
    fragments: fragments.sort((a, b) => b.sizeBp - a.sizeBp).map((f, i) => ({ ...f, index: i + 1 })),
    cuts,
    compatibleEnds,
  };
}

export function previewLigation(
  vectorLengthBp: number,
  fragments: DigestFragment[],
  insertRaw: string
): {
  insertBp: number;
  backboneBp: number;
  productBp: number;
  inFrameMultipleOf3: boolean;
  leftJunction: string;
  rightJunction: string;
} | null {
  const insert = insertRaw
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('>'))
    .join('')
    .toUpperCase()
    .replace(/[^ACGTN]/g, '');
  if (!insert.length || !fragments.length) return null;
  const backboneBp = fragments[0].sizeBp;
  return {
    insertBp: insert.length,
    backboneBp,
    productBp: Math.max(backboneBp, backboneBp + insert.length),
    inFrameMultipleOf3: insert.length % 3 === 0,
    leftJunction: `${fragments[0].leftEnzyme} (${fragments[0].leftOverhang}) → ${insert.slice(0, 12)}…`,
    rightJunction: `…${insert.slice(-12)} → ${fragments[0].rightEnzyme} (${fragments[0].rightOverhang})`,
  };
}

export function scanUniversalPrimers(
  rawSequence: string,
  maxMismatches = 2,
  reaction?: Partial<ReactionConditions>,
  topology: PlasmidTopology = 'circular'
): UniversalPrimerMatch[] {
  const seq = rawSequence.toUpperCase().replace(/[^ACGTN]/g, '');
  const len = seq.length;
  if (len < 18) return [];
  const searchSpace = topology === 'circular' ? seq + seq.slice(0, 30) : seq;
  const matches: UniversalPrimerMatch[] = [];

  for (const primer of UNIVERSAL_SEQUENCING_PRIMERS) {
    const pSeq = primer.sequence.toUpperCase();
    const pLen = pSeq.length;
    const rc = reverseComplement(pSeq);

    let best: UniversalPrimerMatch | null = null;

    // Forward strand search
    for (let i = 0; i <= searchSpace.length - pLen; i++) {
      if (i >= len) break;
      let mm = 0;
      const mmPos: number[] = [];
      let threePrimeMismatch = false;
      for (let j = 0; j < pLen; j++) {
        if (searchSpace[i + j] !== pSeq[j]) {
          mm++;
          mmPos.push(j + 1);
          if (j >= pLen - 2 && maxMismatches === 0) threePrimeMismatch = true;
          if (mm > maxMismatches) break;
        }
      }
      if (!threePrimeMismatch && mm <= maxMismatches) {
        if (!best || mm < best.mismatches) {
          const matchedSeq = searchSpace.slice(i, i + pLen);
          best = {
            primer,
            strand: 1,
            start: i + 1,
            end: ((i + pLen - 1) % len) + 1,
            mismatches: mm,
            mismatchPositions: mmPos,
            tm: quickSantaLuciaTm(pSeq, reaction),
            matchedSeq,
          };
        }
        if (mm === 0) break;
      }
    }

    // Reverse strand search
    if (!best || best.mismatches > 0) {
      for (let i = 0; i <= searchSpace.length - pLen; i++) {
        if (i >= len) break;
        let mm = 0;
        const mmPos: number[] = [];
        for (let j = 0; j < pLen; j++) {
          if (searchSpace[i + j] !== rc[j]) {
            mm++;
            mmPos.push(pLen - j);
            if (mm > maxMismatches) break;
          }
        }
        if (mm <= maxMismatches) {
          if (!best || mm < best.mismatches) {
            const matchedSeq = reverseComplement(searchSpace.slice(i, i + pLen));
            best = {
              primer,
              strand: -1,
              start: i + 1,
              end: ((i + pLen - 1) % len) + 1,
              mismatches: mm,
              mismatchPositions: mmPos.sort((a, b) => a - b),
              tm: quickSantaLuciaTm(pSeq, reaction),
              matchedSeq,
            };
          }
          if (mm === 0) break;
        }
      }
    }

    if (best) matches.push(best);
  }

  return matches.sort((a, b) => a.mismatches - b.mismatches || a.start - b.start);
}

// Standard DNA ladders (bp)
export const DNA_LADDERS: Record<string, { label: string; bands: number[]; brightBands: number[] }> = {
  '1kb-plus': {
    label: '1 kb Plus Ladder',
    bands: [10000, 8000, 6000, 5000, 4000, 3000, 2000, 1500, 1200, 1000, 850, 650, 500, 400, 300, 200, 100],
    brightBands: [3000, 1000, 500],
  },
  '100bp': {
    label: '100 bp Ladder',
    bands: [1500, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100],
    brightBands: [1000, 500],
  },
  '1kb': {
    label: '1 kb Ladder',
    bands: [10000, 8000, 6000, 5000, 4000, 3000, 2000, 1500, 1000, 750, 500, 250],
    brightBands: [3000, 1000],
  },
};

// Returns normalized migration position from 0.06 (wells / largest bp) to 0.94 (dye front / smallest bp)
export function computeGelMigration(bp: number, agarosePct: number): number {
  const safeBp = Math.max(50, Math.min(20000, bp));
  // Higher agarose resolves small bands better; lower agarose spreads out high-kb plasmids
  const logMin = Math.log10(agarosePct >= 2.0 ? 70 : agarosePct >= 1.4 ? 90 : 120);
  const logMax = Math.log10(agarosePct <= 0.9 ? 16000 : agarosePct <= 1.2 ? 12000 : agarosePct <= 1.8 ? 8000 : 4000);
  const norm = (logMax - Math.log10(safeBp)) / (logMax - logMin);
  return Math.max(0.05, Math.min(0.95, 0.07 + norm * 0.85));
}

export type OligoVendor = 'idt' | 'sigma';

// Neutralize leading spreadsheet formula characters (=, +, -, @) for safe CSV/TSV export
function safeCsvCell(val: string | number): string {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
  return `"${str.replace(/"/g, '""')}"`;
}

export function formatOligoOrderSheet(
  source: { namePrefix: string; pair: PrimerPair }[] | SavedPrimerRecord[],
  vendor: OligoVendor,
  scale: string,
  purification: string,
  delimiter: ',' | '\t' = ','
): string {
  const rows: (string | number)[][] = [];
  if (vendor === 'idt') {
    rows.push(['Name', 'Sequence', 'Scale', 'Purification']);
  } else {
    rows.push(['Oligo Name', 'Sequence (5\'->3\')', 'Synthesis Scale', 'Purification', 'Notes']);
  }

  for (const item of source) {
    const baseName = 'label' in item ? item.label.replace(/[^a-zA-Z0-9_-]/g, '_') : item.namePrefix;
    const f = item.pair.forward;
    const r = item.pair.reverse;
    if (vendor === 'idt') {
      rows.push([`${baseName}_F`, f.fullSeqWithOverhang, scale, purification]);
      if (r) rows.push([`${baseName}_R`, r.fullSeqWithOverhang, scale, purification]);
    } else {
      rows.push([`${baseName}_F`, f.fullSeqWithOverhang, scale, purification, `Tm ${f.tm}C`]);
      if (r) rows.push([`${baseName}_R`, r.fullSeqWithOverhang, scale, purification, `Tm ${r.tm}C`]);
    }
  }

  return rows
    .map((r) =>
      delimiter === ','
        ? r.map(safeCsvCell).join(',')
        : r
            .map((c) => {
              const s = String(c ?? '').replace(/[\t\r\n]/g, ' ');
              return /^[=+\-@]/.test(s) ? `'${s}` : s;
            })
            .join('\t')
    )
    .join('\n');
}
