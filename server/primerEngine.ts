import type {
  CpgIsland,
  DesignParams,
  DesignResponse,
  DimerAlignment,
  ExonAlignment,
  HairpinResult,
  OrfFeature,
  PrimerMetrics,
  PrimerPair,
  ReactionConditions,
  SequenceAnalysis,
  StandaloneAnalysisResponse,
} from '../src/types/primer.js';
import { RESTRICTION_ENZYMES } from '../src/data/restrictionEnzymes.js';

export { RESTRICTION_ENZYMES };

// SantaLucia (1998) unified nearest-neighbor parameters
// ΔH in kcal/mol, ΔS in cal/(mol·K)
const NN_DH: Record<string, number> = {
  AA: -7.9, TT: -7.9,
  AT: -7.2,
  TA: -7.2,
  CA: -8.5, TG: -8.5,
  GT: -8.4, AC: -8.4,
  CT: -7.8, AG: -7.8,
  GA: -8.2, TC: -8.2,
  CG: -10.6,
  GC: -9.8,
  GG: -8.0, CC: -8.0,
};

const NN_DS: Record<string, number> = {
  AA: -22.2, TT: -22.2,
  AT: -20.4,
  TA: -21.3,
  CA: -22.7, TG: -22.7,
  GT: -22.4, AC: -22.4,
  CT: -21.0, AG: -21.0,
  GA: -22.2, TC: -22.2,
  CG: -27.2,
  GC: -24.4,
  GG: -19.9, CC: -19.9,
};

// Direct ΔG°37 (kcal/mol) for stacking duplex stability and dimers
const NN_DG37: Record<string, number> = {
  AA: -1.00, TT: -1.00,
  AT: -0.88,
  TA: -0.58,
  CA: -1.45, TG: -1.45,
  GT: -1.44, AC: -1.44,
  CT: -1.28, AG: -1.28,
  GA: -1.30, TC: -1.30,
  CG: -2.17,
  GC: -2.24,
  GG: -1.84, CC: -1.84,
};

const R_GAS = 1.9872; // cal/(mol·K)

export function parseFasta(raw: string): { name: string; sequence: string } {
  const lines = raw.trim().split(/\r?\n/);
  let name = 'Target sequence';
  const seqParts: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('>')) {
      if (seqParts.length === 0) {
        name = trimmed.slice(1).trim() || name;
      } else {
        // Stop at second record header if multiple pasted
        break;
      }
    } else {
      seqParts.push(trimmed.replace(/[^a-zA-Z]/g, '').toUpperCase());
    }
  }
  const clean = seqParts.join('').replace(/U/g, 'T').replace(/[^ACGTRYMKSWBDHVN]/g, '');
  return { name, sequence: clean };
}

export function complementBase(b: string): string {
  switch (b) {
    case 'A': return 'T';
    case 'T': return 'A';
    case 'C': return 'G';
    case 'G': return 'C';
    case 'R': return 'Y';
    case 'Y': return 'R';
    case 'S': return 'S';
    case 'W': return 'W';
    case 'K': return 'M';
    case 'M': return 'K';
    default: return 'N';
  }
}

export function reverseComplement(seq: string): string {
  let out = '';
  for (let i = seq.length - 1; i >= 0; i--) {
    out += complementBase(seq[i]);
  }
  return out;
}

export function isWatsonCrick(a: string, b: string): boolean {
  return (a === 'A' && b === 'T') || (a === 'T' && b === 'A') || (a === 'G' && b === 'C') || (a === 'C' && b === 'G');
}

export function computeIonicStrength(reaction: ReactionConditions): { freeMg_mM: number; naEq_mM: number } {
  const freeMg_mM = Math.max(0, reaction.mg_mM - reaction.dntp_mM);
  // von Ahsen et al. (2001): [Na+ eq] = [Monovalent] + 120 * sqrt([Mg2+ free])
  const naEq_mM = Math.max(1, reaction.monovalent_mM + 120 * Math.sqrt(freeMg_mM));
  return { freeMg_mM: round(freeMg_mM, 3), naEq_mM: round(naEq_mM, 2) };
}

export function isSelfComplementary(seq: string): boolean {
  return seq.length > 0 && seq === reverseComplement(seq);
}

export interface ThermoResult {
  tm: number;
  tmNoDmso: number;
  tmWallace: number;
  tmBasic: number;
  dH: number;
  dS: number;
  dS_salt: number;
  dG37: number;
  gcPct: number;
  endStabilityDg: number;
}

export function calculateThermodynamics(seqRaw: string, reaction: ReactionConditions): ThermoResult {
  const seq = seqRaw.toUpperCase().replace(/[^ACGT]/g, '');
  if (seq.length < 2) {
    return {
      tm: 0, tmNoDmso: 0, tmWallace: 0, tmBasic: 0,
      dH: 0, dS: 0, dS_salt: 0, dG37: 0, gcPct: 0, endStabilityDg: 0,
    };
  }

  let gcCount = 0;
  let atCount = 0;
  for (let i = 0; i < seq.length; i++) {
    const ch = seq[i];
    if (ch === 'G' || ch === 'C') gcCount++;
    else atCount++;
  }
  const gcPct = (gcCount / seq.length) * 100;

  let dH = 0;
  let dS = 0;
  let dG37 = 0;

  // Initiation parameters (SantaLucia 1998)
  const first = seq[0];
  const last = seq[seq.length - 1];
  for (const term of [first, last]) {
    if (term === 'G' || term === 'C') {
      dH += 0.1;
      dS += -2.8;
      dG37 += 0.98;
    } else {
      dH += 2.3;
      dS += 4.1;
      dG37 += 1.03;
    }
  }

  for (let i = 0; i < seq.length - 1; i++) {
    const di = seq.slice(i, i + 2);
    dH += NN_DH[di] ?? -8.0;
    dS += NN_DS[di] ?? -22.0;
    dG37 += NN_DG37[di] ?? -1.2;
  }

  const selfComp = isSelfComplementary(seq);
  if (selfComp) {
    dS += -1.4;
    dG37 += 0.43;
  }

  // Salt correction via von Ahsen (2001) + SantaLucia (1998)
  const { naEq_mM } = computeIonicStrength(reaction);
  const dS_salt = dS + 0.368 * (seq.length - 1) * Math.log(naEq_mM / 1000);

  const ctM = Math.max(1e-12, reaction.primer_nM * 1e-9);
  const symFactor = selfComp ? 1 : 4;
  const tmNoDmso = (dH * 1000) / (dS_salt + R_GAS * Math.log(ctM / symFactor)) - 273.15;
  const tm = tmNoDmso - 0.75 * reaction.dmso_pct;

  // Comparison models
  const tmWallace = 2 * atCount + 4 * gcCount;
  const tmBasic = seq.length < 14
    ? tmWallace
    : 64.9 + (41 * (gcCount - 16.4)) / seq.length;

  // 3' pentamer end stability (last 5 bases, ΔG37)
  let endStabilityDg = 0;
  const tailStart = Math.max(0, seq.length - 5);
  for (let i = tailStart; i < seq.length - 1; i++) {
    const di = seq.slice(i, i + 2);
    endStabilityDg += NN_DG37[di] ?? -1.2;
  }

  return {
    tm: round(tm, 2),
    tmNoDmso: round(tmNoDmso, 2),
    tmWallace: round(tmWallace, 1),
    tmBasic: round(tmBasic, 1),
    dH: round(dH, 2),
    dS: round(dS, 2),
    dS_salt: round(dS_salt, 2),
    dG37: round(dG37, 2),
    gcPct: round(gcPct, 1),
    endStabilityDg: round(endStabilityDg, 2),
  };
}

export function calculateAmpliconTm(seq: string, reaction: ReactionConditions): { tm: number; gcPct: number } {
  const len = seq.length;
  if (len === 0) return { tm: 0, gcPct: 0 };
  let gc = 0;
  for (let i = 0; i < len; i++) {
    if (seq[i] === 'G' || seq[i] === 'C') gc++;
  }
  const gcPct = (gc / len) * 100;
  const { naEq_mM } = computeIonicStrength(reaction);
  const naM = Math.max(0.001, naEq_mM / 1000);
  const tm = 81.5 + 16.6 * Math.log10(naM) + 0.41 * gcPct - 675 / len - 0.65 * reaction.dmso_pct;
  return { tm: round(tm, 1), gcPct: round(gcPct, 1) };
}

function emptyDimer(extensible: boolean, seqA: string, seqB: string): DimerAlignment {
  return {
    dg37: 0,
    extensible,
    matchCount: 0,
    overlap: 0,
    topLine: `5' ${seqA} 3'`,
    bondLine: '   ' + ' '.repeat(seqA.length),
    bottomLine: `3' ${seqB.split('').reverse().join('')} 5'`,
    description: extensible ? 'No 3\'-extensible dimer detected' : 'No significant dimer interaction',
  };
}

/**
 * PerlPrimer-style pairwise dimer evaluator.
 * Evaluates both most-stable duplex ΔG°37 and 3'-extensible duplex ΔG°37.
 */
export function evaluateDimer(seqARaw: string, seqBRaw: string, require3PrimeExtensible: boolean): DimerAlignment {
  const a = seqARaw.toUpperCase();
  const bRev = seqBRaw.toUpperCase().split('').reverse().join('');
  const lenA = a.length;
  const lenB = bRev.length;

  if (lenA === 0 || lenB === 0) return emptyDimer(require3PrimeExtensible, a, seqBRaw);

  let bestDg = 0;
  let bestShift = 0;
  let bestMatches = 0;
  let bestOverlap = 0;
  let bestBondStr = '';

  // Shift represents index in A aligned with bRev[0]
  // Ranges from -(lenB - 1) to (lenA - 1)
  for (let shift = -(lenB - 1); shift <= lenA - 1; shift++) {
    const startA = Math.max(0, shift);
    const endA = Math.min(lenA, shift + lenB);
    const overlap = endA - startA;
    if (overlap < 2) continue;

    // Score contiguous helices (and single-base internal mismatches) with SantaLucia (1998)
    // initiation penalties (+0.98 GC, +1.03 AT) rather than artificially inflating weak alignments.
    let segDg = 0;
    let totalMatches = 0;
    let runLen = 0;
    let a3Paired = false;
    let b3Paired = false;
    let bonds = '';
    let bestSegDg = 0;
    let segMatches = 0;
    let prevMatchIdx = -1;
    let gapLen = 0;
    let segStartBase = '';
    let segEndBase = '';
    let segA3 = false;
    let segB3 = false;

    const finalizeSegment = () => {
      if (segMatches >= 3) {
        // Add SantaLucia (1998) terminal initiation penalties for both ends of the helix
        const termInit =
          ((segStartBase === 'G' || segStartBase === 'C') ? 0.98 : 1.03) +
          ((segEndBase === 'G' || segEndBase === 'C') ? 0.98 : 1.03);
        const totalSegDg = segDg + termInit;
        if (!require3PrimeExtensible || segA3 || segB3) {
          if (totalSegDg < bestSegDg) {
            bestSegDg = totalSegDg;
          }
        }
      }
      segDg = 0;
      segMatches = 0;
      segStartBase = '';
      segEndBase = '';
      segA3 = false;
      segB3 = false;
      gapLen = 0;
    };

    for (let i = startA; i < endA; i++) {
      const j = i - shift;
      const baseA = a[i];
      const baseB = bRev[j];
      if (isWatsonCrick(baseA, baseB)) {
        bonds += '|';
        totalMatches++;
        if (i === lenA - 1) a3Paired = true;
        if (j === 0) b3Paired = true;

        if (segMatches === 0) {
          segStartBase = baseA;
          segMatches = 1;
          runLen = 1;
        } else if (gapLen === 0) {
          const di = a.slice(i - 1, i + 1);
          segDg += NN_DG37[di] ?? -1.2;
          segMatches++;
          runLen++;
        } else if (gapLen === 1) {
          // Single internal mismatch destabilization (~+2.0 kcal/mol)
          segDg += 2.0;
          segMatches++;
          runLen = 1;
          gapLen = 0;
        } else {
          finalizeSegment();
          segStartBase = baseA;
          segMatches = 1;
          runLen = 1;
        }
        segEndBase = baseA;
        prevMatchIdx = i;
        if (i === lenA - 1) segA3 = true;
        if (j === 0) segB3 = true;
      } else {
        bonds += ' ';
        if (segMatches > 0) {
          gapLen++;
          if (gapLen > 1) finalizeSegment();
        }
        runLen = 0;
      }
    }
    if (prevMatchIdx >= 0) finalizeSegment();
    void runLen;

    if (totalMatches < 3) continue;

    let dg = bestSegDg;
    if (require3PrimeExtensible) {
      const a3Anchored = a3Paired && isWatsonCrick(a[lenA - 1], bRev[lenA - 1 - shift]);
      const b3Anchored = b3Paired && isWatsonCrick(a[shift], bRev[0]);
      if (!a3Anchored && !b3Anchored) continue;

      // Require a 3'-end Watson-Crick anchor to belong to the winning duplex segment
      let tailRun = 0;
      if (a3Anchored) {
        for (let k = endA - 1; k >= startA; k--) {
          if (isWatsonCrick(a[k], bRev[k - shift])) tailRun++;
          else break;
        }
      }
      let headRun = 0;
      if (b3Anchored) {
        for (let k = startA; k < endA; k++) {
          if (isWatsonCrick(a[k], bRev[k - shift])) headRun++;
          else break;
        }
      }
      // Reward true template-overhanging polymerase extension (5' template base exists beyond 3' end)
      const aCanExtend = a3Anchored && shift + lenB > lenA && tailRun >= 2;
      const bCanExtend = b3Anchored && shift > 0 && headRun >= 2;
      if (dg === 0 && (tailRun >= 2 || headRun >= 2)) {
        // Evaluate short 2-bp 3' anchor directly
        const anchorRun = Math.max(tailRun, headRun);
        const startIdx = tailRun >= headRun ? endA - tailRun : startA;
        let aDg = 0;
        for (let k = startIdx; k < startIdx + anchorRun - 1; k++) {
          aDg += NN_DG37[a.slice(k, k + 2)] ?? -1.2;
        }
        const tInit =
          ((a[startIdx] === 'G' || a[startIdx] === 'C') ? 0.98 : 1.03) +
          ((a[startIdx + anchorRun - 1] === 'G' || a[startIdx + anchorRun - 1] === 'C') ? 0.98 : 1.03);
        dg = aDg + tInit;
      }
      if (aCanExtend || bCanExtend) dg -= 0.4;
    }

    if (dg < bestDg) {
      bestDg = dg;
      bestShift = shift;
      bestMatches = totalMatches;
      bestOverlap = overlap;
      bestBondStr = bonds;
    }
  }

  if (bestMatches === 0 || bestDg >= 0) {
    return emptyDimer(require3PrimeExtensible, a, seqBRaw);
  }

  // Format crisp ASCII alignment lines
  const leftPadA = bestShift < 0 ? -bestShift : 0;
  const leftPadB = bestShift > 0 ? bestShift : 0;
  const overlapStart = Math.max(0, bestShift) + leftPadA;
  const topLine = `5' ${' '.repeat(leftPadA)}${a} 3'`;
  const bottomLine = `3' ${' '.repeat(leftPadB)}${bRev} 5'`;
  const bondLine = `   ${' '.repeat(overlapStart)}${bestBondStr}`;

  return {
    dg37: round(bestDg, 2),
    extensible: require3PrimeExtensible,
    matchCount: bestMatches,
    overlap: bestOverlap,
    topLine,
    bondLine,
    bottomLine,
    description: require3PrimeExtensible
      ? `3'-extensible duplex (${bestMatches} bp, ${bestOverlap} nt overlap)`
      : `Most stable duplex (${bestMatches} bp, ${bestOverlap} nt overlap)`,
  };
}

/**
 * Hairpin secondary structure scanner using SantaLucia stacking + loop initiation penalty.
 */
export function evaluateHairpin(seqRaw: string): HairpinResult {
  const seq = seqRaw.toUpperCase();
  const n = seq.length;
  let best: HairpinResult = {
    dg37: 0,
    stemLength: 0,
    loopLength: 0,
    stem5: '',
    loop: '',
    stem3: '',
    startIndex: 0,
  };

  for (let i = 0; i < n - 8; i++) {
    for (let stemLen = 3; stemLen <= Math.floor((n - i - 3) / 2); stemLen++) {
      for (let loopLen = 3; loopLen <= Math.min(12, n - i - 2 * stemLen); loopLen++) {
        const s5 = seq.slice(i, i + stemLen);
        const s3Start = i + stemLen + loopLen;
        const s3 = seq.slice(s3Start, s3Start + stemLen);
        const s3Rev = s3.split('').reverse().join('');

        let allMatch = true;
        for (let k = 0; k < stemLen; k++) {
          if (!isWatsonCrick(s5[k], s3Rev[k])) {
            allMatch = false;
            break;
          }
        }
        if (!allMatch) continue;

        // Calculate stem stacking ΔG37
        let dg = 0;
        for (let k = 0; k < stemLen - 1; k++) {
          const di = s5.slice(k, k + 2);
          dg += NN_DG37[di] ?? -1.2;
        }
        // SantaLucia & Hicks (2004) DNA hairpin loop initiation penalties (37 °C, kcal/mol)
        const loopPenalties: Record<number, number> = {
          3: 5.4, 4: 5.6, 5: 5.7, 6: 5.4, 7: 6.0, 8: 5.5, 9: 6.4, 10: 6.5, 11: 6.6, 12: 6.7,
        };
        dg += loopPenalties[loopLen] ?? 6.8;
        // Terminal A-T closing penalties at both ends of the stem
        if (s5[stemLen - 1] === 'A' || s5[stemLen - 1] === 'T') dg += 0.5;
        if (s5[0] === 'A' || s5[0] === 'T') dg += 0.5;

        if (dg < best.dg37) {
          best = {
            dg37: round(dg, 2),
            stemLength: stemLen,
            loopLength: loopLen,
            stem5: s5,
            loop: seq.slice(i + stemLen, s3Start),
            stem3: s3,
            startIndex: i + 1,
          };
        }
      }
    }
  }
  return best;
}

export function maxHomopolymer(seq: string): number {
  let best = 1;
  let cur = 1;
  for (let i = 1; i < seq.length; i++) {
    if (seq[i] === seq[i - 1]) {
      cur++;
      if (cur > best) best = cur;
    } else {
      cur = 1;
    }
  }
  return seq.length ? best : 0;
}

export function countCpg(seq: string): number {
  let c = 0;
  for (let i = 0; i < seq.length - 1; i++) {
    if (seq[i] === 'C' && seq[i + 1] === 'G') c++;
  }
  return c;
}

/**
 * Gardiner-Garden & Frommer (1987) CpG island finder:
 * window >= 200 bp, GC >= 50%, Obs/Exp CpG >= 0.6.
 */
export function detectCpgIslands(seq: string): CpgIsland[] {
  const n = seq.length;
  const win = 200;
  if (n < win) return [];

  const islands: { start: number; end: number }[] = [];
  let inIsland = false;
  let start = 0;

  for (let i = 0; i <= n - win; i += 10) {
    const sub = seq.slice(i, i + win);
    let c = 0;
    let g = 0;
    let cpg = 0;
    for (let j = 0; j < win; j++) {
      const ch = sub[j];
      if (ch === 'C') c++;
      else if (ch === 'G') g++;
      if (j < win - 1 && ch === 'C' && sub[j + 1] === 'G') cpg++;
    }
    const gcPct = ((c + g) / win) * 100;
    const expected = (c * g) / win;
    const obsExp = expected > 0 ? cpg / expected : 0;

    if (gcPct >= 50 && obsExp >= 0.6) {
      if (!inIsland) {
        inIsland = true;
        start = i;
      }
    } else if (inIsland) {
      inIsland = false;
      islands.push({ start, end: i + win - 10 });
    }
  }
  if (inIsland) {
    islands.push({ start, end: n });
  }

  const merged: { start: number; end: number }[] = [];
  for (const isl of islands) {
    const prev = merged[merged.length - 1];
    if (prev && isl.start <= prev.end) {
      prev.end = Math.max(prev.end, isl.end);
    } else {
      merged.push({ ...isl });
    }
  }

  return merged.map((isl) => {
    const sub = seq.slice(isl.start, isl.end);
    let c = 0;
    let g = 0;
    let cpg = 0;
    let nonCpgC = 0;
    for (let j = 0; j < sub.length; j++) {
      const ch = sub[j];
      if (ch === 'C') {
        c++;
        if (j < sub.length - 1 && sub[j + 1] === 'G') {
          cpg++;
        } else {
          nonCpgC++;
        }
      } else if (ch === 'G') {
        g++;
      }
    }
    const len = Math.max(1, sub.length);
    const gcPct = ((c + g) / len) * 100;
    const expected = (c * g) / len;
    const obsExp = expected > 0 ? cpg / expected : 0;
    return {
      start: isl.start + 1,
      end: isl.end,
      length: isl.end - isl.start,
      gcPct: round(gcPct, 1),
      obsExp: round(obsExp, 2),
      cpgCount: cpg,
      cCount: c,
      gCount: g,
      expectedCpg: round(expected, 2),
      cpgDensityPer100bp: round((cpg / len) * 100, 2),
      nonCpgC,
      passesTakaiJones: len >= 500 && gcPct >= 55 && obsExp >= 0.65,
    };
  });
}

/**
 * Finds ORFs in frames +1, +2, +3 (minimum 90 bp / 30 amino acids).
 */
export function detectOrfs(seq: string, minLengthBp = 90): OrfFeature[] {
  const stops = new Set(['TAA', 'TAG', 'TGA']);
  const orfs: OrfFeature[] = [];
  for (let frame = 0; frame < 3; frame++) {
    let i = frame;
    while (i <= seq.length - 6) {
      const codon = seq.slice(i, i + 3);
      if (codon === 'ATG') {
        let j = i + 3;
        while (j <= seq.length - 3) {
          const nextCodon = seq.slice(j, j + 3);
          if (stops.has(nextCodon)) {
            const lenBp = j + 3 - i;
            if (lenBp >= minLengthBp) {
              orfs.push({
                start: i + 1,
                end: j + 3,
                frame: (frame + 1) as 1 | 2 | 3,
                lengthBp: lenBp,
                lengthAa: Math.floor((lenBp - 3) / 3),
              });
            }
            i = j + 3;
            break;
          }
          j += 3;
        }
        if (j > seq.length - 3) break;
      } else {
        i += 3;
      }
    }
  }
  return orfs.sort((a, b) => b.lengthBp - a.lengthBp);
}

/**
 * Bisulphite conversion per Warnecke et al. (2002):
 * converts non-CpG C -> T (sense) or non-CpG G -> A (antisense).
 */
export function bisulphiteConvert(
  seq: string,
  strand: 'sense' | 'antisense'
): { converted: string; cpgSites: number[]; nonCpgCSites: number[] } {
  const chars = seq.split('');
  const cpgSites: number[] = [];
  const nonCpgCSites: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === 'C' && chars[i + 1] === 'G') {
      cpgSites.push(i + 1);
    }
  }

  if (strand === 'sense') {
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] === 'C' && chars[i + 1] !== 'G') {
        chars[i] = 'T';
        nonCpgCSites.push(i + 1);
      }
    }
  } else {
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] === 'G' && chars[i - 1] !== 'C') {
        chars[i] = 'A';
        nonCpgCSites.push(i + 1);
      }
    }
  }

  return { converted: chars.join(''), cpgSites, nonCpgCSites };
}

/**
 * Lightweight cDNA-to-genomic exon-exon aligner (replaces NCBI Spidey dependency).
 * Uses k-mer anchoring to discover exon blocks and intron junctions.
 */
export function alignCdnaToGenomic(cdna: string, genomic: string): { exons: ExonAlignment[]; junctions: number[] } {
  const k = 12;
  if (cdna.length < 30 || genomic.length < 30) return { exons: [], junctions: [] };

  // Build k-mer index for genomic sequence
  const gIndex = new Map<string, number[]>();
  for (let i = 0; i <= genomic.length - k; i++) {
    const kmer = genomic.slice(i, i + k);
    const arr = gIndex.get(kmer);
    if (arr) {
      if (arr.length < 8) arr.push(i);
    } else {
      gIndex.set(kmer, [i]);
    }
  }

  const exons: ExonAlignment[] = [];
  let cPos = 0;
  let gCursor = 0;

  while (cPos <= cdna.length - k) {
    const kmer = cdna.slice(cPos, cPos + k);
    const hits = gIndex.get(kmer);
    const validHit = hits?.find((h) => h >= gCursor);
    if (validHit === undefined) {
      cPos++;
      continue;
    }

    // Extend forward greedily allowing single occasional mismatch? Keep exact for speed & clarity
    let cEnd = cPos + k;
    let gEnd = validHit + k;
    while (cEnd < cdna.length && gEnd < genomic.length && cdna[cEnd] === genomic[gEnd]) {
      cEnd++;
      gEnd++;
    }

    if (cEnd - cPos >= 16) {
      exons.push({
        exonNumber: exons.length + 1,
        cdnaStart: cPos + 1,
        cdnaEnd: cEnd,
        genomicStart: validHit + 1,
        genomicEnd: gEnd,
        length: cEnd - cPos,
      });
      cPos = cEnd;
      gCursor = gEnd;
    } else {
      cPos++;
    }
  }

  // Merge tiny gaps on the same diagonal
  const merged: ExonAlignment[] = [];
  for (const ex of exons) {
    const prev = merged[merged.length - 1];
    if (prev) {
      const cGap = ex.cdnaStart - prev.cdnaEnd - 1;
      const gGap = ex.genomicStart - prev.genomicEnd - 1;
      if (cGap <= 3 && gGap <= 3 && Math.abs(cGap - gGap) <= 1) {
        prev.cdnaEnd = ex.cdnaEnd;
        prev.genomicEnd = ex.genomicEnd;
        prev.length = prev.cdnaEnd - prev.cdnaStart + 1;
        continue;
      }
      prev.intronSizeAfter = Math.max(0, gGap);
    }
    merged.push({ ...ex, exonNumber: merged.length + 1 });
  }

  const junctions: number[] = [];
  for (let i = 0; i < merged.length - 1; i++) {
    if ((merged[i].intronSizeAfter ?? 0) >= 15) {
      junctions.push(merged[i].cdnaEnd);
    }
  }
  return { exons: merged, junctions };
}

export function computeGcProfile(seq: string, windowSize = 40, step = 10): { pos: number; gc: number }[] {
  const out: { pos: number; gc: number }[] = [];
  if (seq.length === 0) return out;
  const win = Math.min(windowSize, seq.length);
  for (let i = 0; i <= Math.max(0, seq.length - win); i += step) {
    let gc = 0;
    for (let j = i; j < i + win; j++) {
      if (seq[j] === 'G' || seq[j] === 'C') gc++;
    }
    out.push({ pos: i + Math.floor(win / 2), gc: round((gc / win) * 100, 1) });
  }
  return out;
}

export function buildPrimerMetrics(
  seq: string,
  start: number,
  end: number,
  strand: 'F' | 'R',
  reaction: ReactionConditions,
  opts?: {
    overhang?: string;
    convertedCSites?: Set<number>;
    junctions?: number[];
    minFlankEachSide?: number;
    originalSeqForCpg?: string;
  }
): PrimerMetrics {
  const cleanSeq = seq.toUpperCase();
  const overhang = (opts?.overhang ?? '').toUpperCase().replace(/[^ACGT]/g, '');
  const fullSeqWithOverhang = overhang + cleanSeq;
  const thermo = calculateThermodynamics(cleanSeq, reaction);
  const selfAny = evaluateDimer(cleanSeq, cleanSeq, false);
  const self3 = evaluateDimer(cleanSeq, cleanSeq, true);
  const hairpin = evaluateHairpin(cleanSeq);
  const lastBase = cleanSeq[cleanSeq.length - 1] ?? '';
  const gcClamp3Prime = lastBase === 'G' || lastBase === 'C';
  const polyX = maxHomopolymer(cleanSeq);

  const cpgSource = opts?.originalSeqForCpg ?? cleanSeq;
  const cpgCount = countCpg(cpgSource);

  let convertedCCount = 0;
  let convertedC3Prime = false;
  if (opts?.convertedCSites) {
    for (let p = start; p <= end; p++) {
      if (opts.convertedCSites.has(p)) {
        convertedCCount++;
        if (strand === 'F' && p >= end - 3) convertedC3Prime = true;
        if (strand === 'R' && p <= start + 3) convertedC3Prime = true;
      }
    }
  }

  let spansJunction: number | undefined;
  if (opts?.junctions && opts.junctions.length > 0) {
    const flank = opts.minFlankEachSide ?? 4;
    for (const jPos of opts.junctions) {
      if (jPos >= start + flank - 1 && jPos <= end - flank) {
        spansJunction = jPos;
        break;
      }
    }
  }

  const warnings: string[] = [];
  if (thermo.endStabilityDg < -9.0) warnings.push('Strong 3\' end stability (risk of mispriming)');
  if (self3.dg37 < -4.5) warnings.push('Significant 3\'-extensible self-dimer');
  if (hairpin.dg37 < -3.0) warnings.push('Stable hairpin secondary structure');
  if (polyX >= 5) warnings.push(`Homopolymer run of ${polyX} bp`);
  if (thermo.gcPct < 30 || thermo.gcPct > 65) warnings.push(`Extreme GC content (${thermo.gcPct}%)`);

  return {
    seq: cleanSeq,
    fullSeqWithOverhang,
    overhangAdded: overhang,
    length: cleanSeq.length,
    start,
    end,
    strand,
    tm: thermo.tm,
    tmWallace: thermo.tmWallace,
    tmBasic: thermo.tmBasic,
    tmNoDmso: thermo.tmNoDmso,
    gcPct: thermo.gcPct,
    dH: thermo.dH,
    dS: thermo.dS,
    dG37: thermo.dG37,
    endStabilityDg: thermo.endStabilityDg,
    gcClamp3Prime,
    cpgCount,
    convertedC3Prime,
    convertedCCount,
    spansJunction,
    maxPolyX: polyX,
    selfDimerAny: selfAny,
    selfDimer3Prime: self3,
    hairpin,
    warnings,
  };
}

function buildInFrameOverhang(enzymeSite: string, start1Based: number, orfStart1Based: number | null, strand: 'F' | 'R', keepInFrame: boolean): string {
  const enz = RESTRICTION_ENZYMES.find((e) => e.name.toLowerCase() === enzymeSite.toLowerCase());
  const baseOverhang = enz ? enz.overhang : enzymeSite.toUpperCase().replace(/[^ACGT]/g, '');
  if (!baseOverhang || !keepInFrame || !orfStart1Based || strand === 'R' || start1Based < orfStart1Based) {
    return baseOverhang;
  }
  const offset = (start1Based - orfStart1Based) % 3;
  const padNeeded = (3 - ((offset + 3) % 3)) % 3;
  const pads = ['', 'G', 'GC'];
  return baseOverhang + pads[padNeeded];
}

export function analyzeSequenceOnly(rawSeq: string, name = 'Target sequence', genomicRaw?: string, manualJunctions?: number[], mode: DesignParams['mode'] = 'standard', bisStrand: 'sense' | 'antisense' = 'sense'): SequenceAnalysis {
  const parsed = parseFasta(rawSeq);
  const cleanSequence = parsed.sequence;
  const seqName = name && name !== 'Target sequence' ? name : parsed.name;

  const baseCounts = { A: 0, C: 0, G: 0, T: 0, N: 0 };
  for (let i = 0; i < cleanSequence.length; i++) {
    const ch = cleanSequence[i];
    if (ch === 'A' || ch === 'C' || ch === 'G' || ch === 'T') baseCounts[ch]++;
    else baseCounts.N++;
  }
  const gcPct = cleanSequence.length
    ? round(((baseCounts.G + baseCounts.C) / cleanSequence.length) * 100, 1)
    : 0;

  const orfs = detectOrfs(cleanSequence);
  const cpgIslands = detectCpgIslands(cleanSequence);
  const gcProfile = computeGcProfile(cleanSequence);

  let convertedSequence: string | undefined;
  let cpgSites: number[] = [];
  let nonCpgCSites: number[] = [];
  if (mode === 'bisulphite') {
    const bis = bisulphiteConvert(cleanSequence, bisStrand);
    convertedSequence = bis.converted;
    cpgSites = bis.cpgSites;
    nonCpgCSites = bis.nonCpgCSites;
  } else {
    for (let i = 0; i < cleanSequence.length - 1; i++) {
      if (cleanSequence[i] === 'C' && cleanSequence[i + 1] === 'G') cpgSites.push(i + 1);
    }
  }

  let exons: ExonAlignment[] = [];
  let junctions: number[] = manualJunctions ? manualJunctions.filter((n) => n > 0 && n < cleanSequence.length) : [];
  if (genomicRaw && genomicRaw.trim().length > 30) {
    const gParsed = parseFasta(genomicRaw);
    const aln = alignCdnaToGenomic(cleanSequence, gParsed.sequence);
    exons = aln.exons;
    if (aln.junctions.length > 0 && junctions.length === 0) {
      junctions = aln.junctions;
    }
  }

  return {
    name: seqName,
    cleanSequence,
    convertedSequence,
    length: cleanSequence.length,
    gcPct,
    baseCounts,
    orfs,
    cpgIslands,
    cpgSites,
    nonCpgCSites,
    junctions,
    exons,
    gcProfile,
  };
}

function scorePrimerSingle(p: PrimerMetrics, optTm: number, optLen: number, optGc: number, mode: DesignParams['mode']): number {
  let score = 100;
  score -= Math.abs(p.tm - optTm) * 3.5;
  score -= Math.abs(p.length - optLen) * 1.1;
  score -= Math.abs(p.gcPct - optGc) * 0.35;
  if (p.selfDimer3Prime.dg37 < -3) score -= Math.abs(p.selfDimer3Prime.dg37 + 3) * 3.5;
  if (p.selfDimerAny.dg37 < -5) score -= Math.abs(p.selfDimerAny.dg37 + 5) * 1.8;
  if (p.hairpin.dg37 < -2) score -= Math.abs(p.hairpin.dg37 + 2) * 3.0;
  if (p.endStabilityDg < -9) score -= 6;
  if (p.gcClamp3Prime && mode !== 'bisulphite') score += 2.5;
  if (p.maxPolyX >= 4) score -= (p.maxPolyX - 3) * 2.5;
  if (mode === 'bisulphite') {
    if (p.convertedC3Prime) score += 8;
    score -= p.cpgCount * 4;
    score += Math.min(6, p.convertedCCount * 1.2);
  }
  if (mode === 'realtime' && p.spansJunction) {
    score += 12;
  }
  return score;
}

export function designPrimers(params: DesignParams): DesignResponse {
  const t0 = performance.now();
  const analysis = analyzeSequenceOnly(
    params.sequence,
    params.sequenceName,
    params.genomicSequence,
    params.junctions,
    params.mode,
    params.bisulphiteStrand
  );
  const template = params.mode === 'bisulphite' && analysis.convertedSequence
    ? analysis.convertedSequence
    : analysis.cleanSequence;

  const { freeMg_mM, naEq_mM } = computeIonicStrength(params.reaction);
  const convertedSet = new Set(analysis.nonCpgCSites);
  const primaryOrf = analysis.orfs[0]?.start ?? null;

  if (template.length < Math.max(40, params.minLength + 10)) {
    return {
      analysis,
      pairs: [],
      naEq_mM,
      freeMg_mM,
      stats: {
        elapsedMs: round(performance.now() - t0, 2),
        fwdCandidates: 0,
        revCandidates: 0,
        pairsEvaluated: 0,
        pairsPassed: 0,
        engine: 'TypeScript PerlPrimer Engine (Express)',
      },
    };
  }

  let targetStart = Math.max(1, params.targetStart ?? 1);
  let targetEnd = Math.min(template.length, params.targetEnd ?? template.length);
  if (targetStart > targetEnd) {
    [targetStart, targetEnd] = [targetEnd, targetStart];
  }

  const optTm = (params.minTm + params.maxTm) / 2;
  const optLen = (params.minLength + params.maxLength) / 2;
  const optGc = (params.minGc + params.maxGc) / 2;

  // Sequencing mode: pick evenly spaced unidirectional (or bidirectional) primers
  if (params.mode === 'sequencing') {
    const seqPairs: PrimerPair[] = [];
    const spacing = Math.max(120, params.seqSpacing || 500);
    let idx = 1;
    let fwdCount = 0;

    for (let anchor = targetStart; anchor <= targetEnd - params.minLength; anchor += spacing) {
      const winStart = Math.max(1, anchor - 60);
      const winEnd = Math.min(template.length - params.minLength, anchor + 60);
      let bestPrimer: PrimerMetrics | null = null;
      let bestScore = -1e9;

      for (let pos = winStart; pos <= winEnd; pos++) {
        for (let len = params.minLength; len <= params.maxLength; len++) {
          if (pos + len - 1 > template.length) continue;
          const seq = template.slice(pos - 1, pos - 1 + len);
          if (seq.includes('N')) continue;
          const polyX = maxHomopolymer(seq);
          if (polyX > params.maxPolyX) continue;
          const th = calculateThermodynamics(seq, params.reaction);
          if (th.tm < params.minTm || th.tm > params.maxTm) continue;
          if (th.gcPct < params.minGc || th.gcPct > params.maxGc) continue;
          if (params.requireGcClamp3Prime && seq[len - 1] !== 'G' && seq[len - 1] !== 'C') continue;
          fwdCount++;
          const m = buildPrimerMetrics(seq, pos, pos + len - 1, 'F', params.reaction);
          if (m.selfDimer3Prime.dg37 < params.maxExtensibleDimerDg) continue;
          if (m.hairpin.dg37 < params.maxHairpinDg) continue;
          const sc = scorePrimerSingle(m, optTm, optLen, optGc, 'sequencing');
          if (sc > bestScore) {
            bestScore = sc;
            bestPrimer = m;
          }
        }
      }

      if (bestPrimer) {
        seqPairs.push({
          id: `seq-${idx}`,
          rank: idx,
          mode: 'sequencing',
          forward: bestPrimer,
          productSize: Math.min(template.length - bestPrimer.start + 1, spacing),
          ampliconTm: bestPrimer.tm,
          ampliconGc: bestPrimer.gcPct,
          deltaTm: 0,
          optimalTa: round(bestPrimer.tm - 4, 1),
          cpgsInAmplicon: countCpg(analysis.cleanSequence.slice(bestPrimer.start - 1, bestPrimer.start - 1 + Math.min(spacing, template.length))),
          score: round(Math.max(0, Math.min(100, bestScore)), 1),
          flags: [`Read ${idx} · ~${spacing} bp spacing`],
        });
        idx++;
      }

      if (params.seqBidirectional && anchor + spacing <= targetEnd) {
        const revAnchor = Math.min(template.length - params.minLength, anchor + spacing);
        let bestRev: PrimerMetrics | null = null;
        let bestRevScore = -1e9;
        for (let pos = Math.max(1, revAnchor - 60); pos <= Math.min(template.length - params.minLength, revAnchor + 60); pos++) {
          for (let len = params.minLength; len <= params.maxLength; len++) {
            if (pos + len - 1 > template.length) continue;
            const rawSlice = template.slice(pos - 1, pos - 1 + len);
            if (rawSlice.includes('N')) continue;
            const revSeq = reverseComplement(rawSlice);
            if (maxHomopolymer(revSeq) > params.maxPolyX) continue;
            const th = calculateThermodynamics(revSeq, params.reaction);
            if (th.tm < params.minTm || th.tm > params.maxTm) continue;
            if (th.gcPct < params.minGc || th.gcPct > params.maxGc) continue;
            const m = buildPrimerMetrics(revSeq, pos, pos + len - 1, 'R', params.reaction);
            if (m.selfDimer3Prime.dg37 < params.maxExtensibleDimerDg) continue;
            const sc = scorePrimerSingle(m, optTm, optLen, optGc, 'sequencing');
            if (sc > bestRevScore) {
              bestRevScore = sc;
              bestRev = m;
            }
          }
        }
        if (bestRev) {
          seqPairs.push({
            id: `seq-rev-${idx}`,
            rank: idx,
            mode: 'sequencing',
            forward: bestRev,
            productSize: Math.min(bestRev.end, spacing),
            ampliconTm: bestRev.tm,
            ampliconGc: bestRev.gcPct,
            deltaTm: 0,
            optimalTa: round(bestRev.tm - 4, 1),
            cpgsInAmplicon: countCpg(analysis.cleanSequence.slice(Math.max(0, bestRev.end - spacing), bestRev.end)),
            score: round(Math.max(0, Math.min(100, bestRevScore)), 1),
            flags: [`Reverse read ${idx}`],
          });
          idx++;
        }
      }
    }

    return {
      analysis,
      pairs: seqPairs,
      naEq_mM,
      freeMg_mM,
      stats: {
        elapsedMs: round(performance.now() - t0, 2),
        fwdCandidates: fwdCount,
        revCandidates: 0,
        pairsEvaluated: fwdCount,
        pairsPassed: seqPairs.length,
        engine: 'TypeScript PerlPrimer Engine (Express)',
      },
    };
  }

  // Generate candidate pools for Forward and Reverse using fast two-stage screening:
  // Stage 1: length, GC%, Tm, poly-X, mode constraints (O(n*L))
  // Stage 2: full 3'-extensible dimer + hairpin screening on top ranked candidates
  const maxStep = template.length > 2500 ? 3 : template.length > 1200 ? 2 : 1;
  const effectiveMaxPolyX = params.mode === 'bisulphite' ? Math.max(params.maxPolyX, 6) : params.maxPolyX;

  interface PreCand {
    seq: string;
    origSlice: string;
    start: number;
    end: number;
    tm: number;
    gcPct: number;
    preScore: number;
  }

  const fwdPre: PreCand[] = [];
  const revPre: PreCand[] = [];

  for (let start = targetStart; start <= targetEnd - params.minLength + 1; start += maxStep) {
    for (let len = params.minLength; len <= params.maxLength; len++) {
      const end = start + len - 1;
      if (end > targetEnd) continue;

      const origSlice = analysis.cleanSequence.slice(start - 1, end);
      const seq = template.slice(start - 1, end);
      if (seq.includes('N')) continue;

      if (params.mode === 'bisulphite') {
        if (countCpg(origSlice) > params.maxCpgInPrimer) continue;
        if (params.excludeRepeats && /(AT){5,}|(TA){5,}|TTTTTTT|AAAAAAA/.test(seq)) continue;
        if (params.requireConverted3Prime) {
          let hasConv3 = false;
          for (let p = Math.max(start, end - 3); p <= end; p++) {
            if (convertedSet.has(p)) {
              hasConv3 = true;
              break;
            }
          }
          if (!hasConv3) continue;
        }
      }

      if (params.requireGcClamp3Prime && params.mode !== 'bisulphite') {
        const last = seq[len - 1];
        if (last !== 'G' && last !== 'C') continue;
      }

      if (maxHomopolymer(seq) > effectiveMaxPolyX) continue;

      const th = calculateThermodynamics(seq, params.reaction);
      if (th.tm < params.minTm || th.tm > params.maxTm) continue;
      if (th.gcPct < params.minGc || th.gcPct > params.maxGc) continue;

      let preScore = 100 - Math.abs(th.tm - optTm) * 3.5 - Math.abs(len - optLen) * 1.0 - Math.abs(th.gcPct - optGc) * 0.35;
      if (params.mode === 'realtime' && analysis.junctions.some((j) => j >= start + params.minFlankEachSide - 1 && j <= end - params.minFlankEachSide)) {
        preScore += 14;
      }
      if (params.mode === 'bisulphite') {
        preScore += countCpg(origSlice) === 0 ? 5 : -5;
      }
      fwdPre.push({ seq, origSlice, start, end, tm: th.tm, gcPct: th.gcPct, preScore });
    }
  }

  for (let start = targetStart; start <= targetEnd - params.minLength + 1; start += maxStep) {
    for (let len = params.minLength; len <= params.maxLength; len++) {
      const end = start + len - 1;
      if (end > targetEnd) continue;

      const origSlice = analysis.cleanSequence.slice(start - 1, end);
      const rawSlice = template.slice(start - 1, end);
      if (rawSlice.includes('N')) continue;

      const revSeq = reverseComplement(rawSlice);

      if (params.mode === 'bisulphite') {
        if (countCpg(origSlice) > params.maxCpgInPrimer) continue;
        if (params.excludeRepeats && /(AT){5,}|(TA){5,}|TTTTTTT|AAAAAAA/.test(revSeq)) continue;
        if (params.requireConverted3Prime) {
          let hasConv3 = false;
          for (let p = start; p <= Math.min(end, start + 3); p++) {
            if (convertedSet.has(p)) {
              hasConv3 = true;
              break;
            }
          }
          if (!hasConv3) continue;
        }
      }

      if (params.requireGcClamp3Prime && params.mode !== 'bisulphite') {
        const last = revSeq[len - 1];
        if (last !== 'G' && last !== 'C') continue;
      }

      if (maxHomopolymer(revSeq) > effectiveMaxPolyX) continue;

      const th = calculateThermodynamics(revSeq, params.reaction);
      if (th.tm < params.minTm || th.tm > params.maxTm) continue;
      if (th.gcPct < params.minGc || th.gcPct > params.maxGc) continue;

      let preScore = 100 - Math.abs(th.tm - optTm) * 3.5 - Math.abs(len - optLen) * 1.0 - Math.abs(th.gcPct - optGc) * 0.35;
      if (params.mode === 'realtime' && analysis.junctions.some((j) => j >= start + params.minFlankEachSide - 1 && j <= end - params.minFlankEachSide)) {
        preScore += 14;
      }
      if (params.mode === 'bisulphite') {
        preScore += countCpg(origSlice) === 0 ? 5 : -5;
      }
      revPre.push({ seq: revSeq, origSlice, start, end, tm: th.tm, gcPct: th.gcPct, preScore });
    }
  }

  // Spread selection across positions while keeping high thermodynamic scores
  const pickDiverseTop = (pool: PreCand[], limit: number): PreCand[] => {
    const sorted = [...pool].sort((a, b) => b.preScore - a.preScore);
    const chosen: PreCand[] = [];
    const seenBuckets = new Map<number, number>();
    for (const c of sorted) {
      if (chosen.length >= limit) break;
      const bucket = Math.floor(c.start / 15);
      const count = seenBuckets.get(bucket) ?? 0;
      if (count < 4 || sorted.length <= limit) {
        chosen.push(c);
        seenBuckets.set(bucket, count + 1);
      }
    }
    if (chosen.length < limit) {
      const used = new Set(chosen);
      for (const c of sorted) {
        if (chosen.length >= limit) break;
        if (!used.has(c)) chosen.push(c);
      }
    }
    return chosen;
  };

  const fwdCandidates: { metrics: PrimerMetrics; score: number }[] = [];
  for (const c of pickDiverseTop(fwdPre, 220)) {
    const overhang = params.mode === 'standard' && params.fwdOverhang
      ? buildInFrameOverhang(params.fwdOverhang, c.start, primaryOrf, 'F', params.keepInFrame)
      : '';
    const m = buildPrimerMetrics(c.seq, c.start, c.end, 'F', params.reaction, {
      overhang,
      convertedCSites: params.mode === 'bisulphite' ? convertedSet : undefined,
      junctions: params.mode === 'realtime' ? analysis.junctions : undefined,
      minFlankEachSide: params.minFlankEachSide,
      originalSeqForCpg: c.origSlice,
    });
    if (m.selfDimer3Prime.dg37 < params.maxExtensibleDimerDg) continue;
    if (m.selfDimerAny.dg37 < params.maxAnyDimerDg) continue;
    if (m.hairpin.dg37 < params.maxHairpinDg) continue;
    fwdCandidates.push({ metrics: m, score: scorePrimerSingle(m, optTm, optLen, optGc, params.mode) });
  }

  const revCandidates: { metrics: PrimerMetrics; score: number }[] = [];
  for (const c of pickDiverseTop(revPre, 220)) {
    const overhang = params.mode === 'standard' && params.revOverhang
      ? buildInFrameOverhang(params.revOverhang, c.start, primaryOrf, 'R', params.keepInFrame)
      : '';
    const m = buildPrimerMetrics(c.seq, c.start, c.end, 'R', params.reaction, {
      overhang,
      convertedCSites: params.mode === 'bisulphite' ? convertedSet : undefined,
      junctions: params.mode === 'realtime' ? analysis.junctions : undefined,
      minFlankEachSide: params.minFlankEachSide,
      originalSeqForCpg: c.origSlice,
    });
    if (m.selfDimer3Prime.dg37 < params.maxExtensibleDimerDg) continue;
    if (m.selfDimerAny.dg37 < params.maxAnyDimerDg) continue;
    if (m.hairpin.dg37 < params.maxHairpinDg) continue;
    revCandidates.push({ metrics: m, score: scorePrimerSingle(m, optTm, optLen, optGc, params.mode) });
  }

  const topFwd = fwdCandidates.sort((a, b) => b.score - a.score).slice(0, 120);
  const topRev = revCandidates.sort((a, b) => b.score - a.score).slice(0, 120);

  let pairsEvaluated = 0;
  let pairsPassed = 0;
  const pairs: PrimerPair[] = [];

  for (const fItem of topFwd) {
    const f = fItem.metrics;
    for (const rItem of topRev) {
      const r = rItem.metrics;
      if (r.start <= f.end) continue;
      const productSize = r.end - f.start + 1;
      if (productSize < params.minAmplicon || productSize > params.maxAmplicon) continue;

      pairsEvaluated++;
      const deltaTm = Math.abs(f.tm - r.tm);
      if (deltaTm > params.maxDeltaTm) continue;

      // In Real-Time QPCR mode, enforce intron-exon junction requirement if requested
      const pairJunction = f.spansJunction ?? r.spansJunction ?? analysis.junctions.find((j) => j > f.end && j < r.start);
      if (params.mode === 'realtime' && params.requireSpanJunction && analysis.junctions.length > 0 && !f.spansJunction && !r.spansJunction) {
        continue;
      }

      const crossAny = evaluateDimer(f.seq, r.seq, false);
      if (crossAny.dg37 < params.maxAnyDimerDg) continue;
      const cross3 = evaluateDimer(f.seq, r.seq, true);
      if (cross3.dg37 < params.maxExtensibleDimerDg) continue;

      pairsPassed++;

      const origAmplicon = analysis.cleanSequence.slice(f.start - 1, r.end);
      const convAmplicon = template.slice(f.start - 1, r.end);
      const ampStats = calculateAmpliconTm(convAmplicon, params.reaction);
      const cpgsInAmplicon = countCpg(origAmplicon);

      let pairScore = (fItem.score + rItem.score) / 2;
      pairScore -= deltaTm * 4.5;
      if (cross3.dg37 < -3) pairScore -= Math.abs(cross3.dg37 + 3) * 4.0;
      if (crossAny.dg37 < -5) pairScore -= Math.abs(crossAny.dg37 + 5) * 2.0;

      const flags: string[] = [];
      if (params.mode === 'bisulphite') {
        pairScore += Math.min(12, cpgsInAmplicon * 0.8);
        flags.push(`${cpgsInAmplicon} CpGs spanned`);
        if (f.convertedC3Prime && r.convertedC3Prime) flags.push('3\' converted C on both');
      }
      if (params.mode === 'realtime') {
        if (f.spansJunction) {
          pairScore += 10;
          flags.push(`Fwd spans jxn @${f.spansJunction}`);
        } else if (r.spansJunction) {
          pairScore += 10;
          flags.push(`Rev spans jxn @${r.spansJunction}`);
        } else if (pairJunction) {
          pairScore += 4;
          flags.push(`Flanks jxn @${pairJunction}`);
        }
      }
      if (params.mode === 'standard' && params.fwdOverhang) {
        flags.push(`5' ${params.fwdOverhang}${params.revOverhang ? '/' + params.revOverhang : ''}`);
      }
      if (f.gcClamp3Prime && r.gcClamp3Prime) {
        flags.push('Dual 3\' GC clamp');
      }

      const inFrameVerified =
        primaryOrf !== null && f.start >= primaryOrf && params.keepInFrame && Boolean(params.fwdOverhang);
      const frameNote = inFrameVerified
        ? `Adjusted to ORF +${analysis.orfs[0].frame} (ATG @${primaryOrf})`
        : undefined;

      // Optimal annealing temperature (Rychlik et al., 1990 approximation)
      const lowerTm = Math.min(f.tm, r.tm);
      const optimalTa = round(0.3 * lowerTm + 0.7 * ampStats.tm - 14.9, 1);

      pairs.push({
        id: `${f.start}-${r.end}`,
        rank: 0,
        mode: params.mode,
        forward: f,
        reverse: r,
        productSize,
        ampliconTm: ampStats.tm,
        ampliconGc: ampStats.gcPct,
        deltaTm: round(deltaTm, 2),
        optimalTa: Math.max(45, Math.min(72, optimalTa)),
        crossDimerAny: crossAny,
        crossDimer3Prime: cross3,
        cpgsInAmplicon,
        spansJunction: pairJunction,
        inFrameVerified,
        frameNote,
        score: round(Math.max(0, Math.min(100, pairScore)), 1),
        flags,
      });
    }
  }

  // Sort by score and deduplicate heavily overlapping start coordinates so users see diverse amplicons
  pairs.sort((a, b) => b.score - a.score);
  const diverse: PrimerPair[] = [];
  for (const p of pairs) {
    if (diverse.length >= params.maxResults) break;
    const tooClose = diverse.some(
      (ex) =>
        Math.abs(ex.forward.start - p.forward.start) <= 8 &&
        Math.abs((ex.reverse?.end ?? 0) - (p.reverse?.end ?? 0)) <= 8
    );
    if (!tooClose) {
      diverse.push({ ...p, rank: diverse.length + 1 });
    }
  }

  // If diversity filter was too strict, top up with remaining best pairs
  if (diverse.length < params.maxResults) {
    const usedIds = new Set(diverse.map((d) => d.id));
    for (const p of pairs) {
      if (diverse.length >= params.maxResults) break;
      if (!usedIds.has(p.id)) {
        diverse.push({ ...p, rank: diverse.length + 1 });
        usedIds.add(p.id);
      }
    }
  }

  return {
    analysis,
    pairs: diverse,
    naEq_mM,
    freeMg_mM,
    stats: {
      elapsedMs: round(performance.now() - t0, 2),
      fwdCandidates: fwdPre.length,
      revCandidates: revPre.length,
      pairsEvaluated,
      pairsPassed,
      engine: 'TypeScript PerlPrimer Engine (Express)',
    },
  };
}

export function analyzeStandalonePrimers(
  fwdSeqRaw: string,
  revSeqRaw: string | undefined,
  reaction: ReactionConditions
): StandaloneAnalysisResponse {
  const t0 = performance.now();
  const cleanF = fwdSeqRaw.toUpperCase().replace(/[^ACGT]/g, '');
  const cleanR = revSeqRaw ? revSeqRaw.toUpperCase().replace(/[^ACGT]/g, '') : '';
  const { freeMg_mM, naEq_mM } = computeIonicStrength(reaction);

  const forward = buildPrimerMetrics(cleanF, 1, cleanF.length, 'F', reaction);
  const reverse = cleanR.length >= 2 ? buildPrimerMetrics(cleanR, 1, cleanR.length, 'R', reaction) : undefined;
  const crossDimerAny = reverse ? evaluateDimer(cleanF, cleanR, false) : undefined;
  const crossDimer3Prime = reverse ? evaluateDimer(cleanF, cleanR, true) : undefined;
  const deltaTm = reverse ? round(Math.abs(forward.tm - reverse.tm), 2) : undefined;
  const optimalTa = reverse
    ? Math.max(45, Math.min(72, round(Math.min(forward.tm, reverse.tm) - 4, 1)))
    : Math.max(45, Math.min(72, round(forward.tm - 4, 1)));

  // Melt curve (sigmoidal two-state transition model around calculated Tm)
  const meltCurve: StandaloneAnalysisResponse['meltCurve'] = [];
  const kSlope = 0.42;
  for (let temp = 35; temp <= 90; temp += 1) {
    const fwdFraction = round(1 / (1 + Math.exp((temp - forward.tm) * kSlope)), 3);
    const revFraction = reverse ? round(1 / (1 + Math.exp((temp - reverse.tm) * kSlope)), 3) : undefined;
    meltCurve.push({ temp, fwdFraction, revFraction });
  }

  // Mg2+ sensitivity curve (0.5 to 5.0 mM)
  const mgSensitivity: StandaloneAnalysisResponse['mgSensitivity'] = [];
  for (let mg = 0.5; mg <= 5.0; mg += 0.5) {
    const rc = { ...reaction, mg_mM: mg };
    const fT = calculateThermodynamics(cleanF, rc).tm;
    const rT = reverse ? calculateThermodynamics(cleanR, rc).tm : undefined;
    mgSensitivity.push({ mg: round(mg, 1), fwdTm: fT, revTm: rT });
  }

  // DMSO sensitivity curve (0 to 10%)
  const dmsoSensitivity: StandaloneAnalysisResponse['dmsoSensitivity'] = [];
  for (let dmso = 0; dmso <= 10; dmso += 1) {
    const rc = { ...reaction, dmso_pct: dmso };
    const fT = calculateThermodynamics(cleanF, rc).tm;
    const rT = reverse ? calculateThermodynamics(cleanR, rc).tm : undefined;
    dmsoSensitivity.push({ dmso, fwdTm: fT, revTm: rT });
  }

  return {
    forward,
    reverse,
    crossDimerAny,
    crossDimer3Prime,
    deltaTm,
    optimalTa,
    naEq_mM,
    freeMg_mM,
    meltCurve,
    mgSensitivity,
    dmsoSensitivity,
    elapsedMs: round(performance.now() - t0, 2),
  };
}

function round(val: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}
