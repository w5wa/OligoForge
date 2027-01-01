import type {
  DesignParams,
  DesignResponse,
  ReactionConditions,
  RestrictionEnzyme,
  StandaloneAnalysisResponse,
} from '../types/primer';
import { RESTRICTION_ENZYMES } from '../data/restrictionEnzymes';
import {
  analyzeStandalonePrimers as runLocalAnalyze,
  designPrimers as runLocalDesign,
} from '../../server/primerEngine';

export type EngineSource = 'local-wasm-ready' | 'server' | 'offline-browser';

function isStandaloneDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  return (
    proto === 'tauri:' ||
    proto === 'file:' ||
    proto === 'app:' ||
    '__TAURI_INTERNALS__' in window ||
    '__TAURI__' in window
  );
}

function shouldPreferLocalEngine(): boolean {
  if (import.meta.env.VITE_STATIC_HOST === 'true') return true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (isStandaloneDesktopRuntime()) return true;
  return false;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeReaction(r?: Partial<ReactionConditions>): ReactionConditions {
  return {
    monovalent_mM: clampNum(r?.monovalent_mM, 0, 1000, 50),
    mg_mM: clampNum(r?.mg_mM, 0, 20, 1.5),
    dntp_mM: clampNum(r?.dntp_mM, 0, 10, 0.2),
    primer_nM: clampNum(r?.primer_nM, 1, 5000, 200),
    dmso_pct: clampNum(r?.dmso_pct, 0, 20, 0),
  };
}

function sanitizeDesignParams(body: Partial<DesignParams>): DesignParams {
  const sequence = typeof body.sequence === 'string' ? body.sequence : '';
  if (sequence.trim().length < 20) {
    throw new Error('Please provide a nucleotide sequence of at least 20 bp.');
  }

  const params: DesignParams = {
    mode: body.mode ?? 'standard',
    sequence,
    sequenceName: body.sequenceName ?? 'Target sequence',
    genomicSequence: body.genomicSequence,
    reaction: sanitizeReaction(body.reaction),
    minLength: Math.round(clampNum(body.minLength, 12, 40, 18)),
    maxLength: Math.round(clampNum(body.maxLength, 12, 45, 24)),
    minTm: clampNum(body.minTm, 35, 85, 57),
    maxTm: clampNum(body.maxTm, 35, 90, 63),
    maxDeltaTm: clampNum(body.maxDeltaTm, 0.2, 15, 2.5),
    minGc: clampNum(body.minGc, 5, 90, 40),
    maxGc: clampNum(body.maxGc, 10, 95, 65),
    minAmplicon: Math.round(clampNum(body.minAmplicon, 40, 5000, 120)),
    maxAmplicon: Math.round(clampNum(body.maxAmplicon, 50, 10000, 450)),
    requireGcClamp3Prime: Boolean(body.requireGcClamp3Prime),
    maxPolyX: Math.round(clampNum(body.maxPolyX, 2, 10, 4)),
    max3PrimeSelfComp: Math.round(clampNum(body.max3PrimeSelfComp, 1, 10, 4)),
    maxAnyDimerDg: clampNum(body.maxAnyDimerDg, -30, 0, -9),
    maxExtensibleDimerDg: clampNum(body.maxExtensibleDimerDg, -30, 0, -6),
    maxHairpinDg: clampNum(body.maxHairpinDg, -20, 0, -4.5),
    targetStart: body.targetStart ? Math.round(Number(body.targetStart)) : undefined,
    targetEnd: body.targetEnd ? Math.round(Number(body.targetEnd)) : undefined,
    detectOrf: body.detectOrf !== false,
    fwdOverhang: body.fwdOverhang ?? '',
    revOverhang: body.revOverhang ?? '',
    keepInFrame: Boolean(body.keepInFrame),
    junctions: Array.isArray(body.junctions)
      ? body.junctions.map(Number).filter((n) => Number.isFinite(n) && n > 0)
      : [],
    requireSpanJunction: Boolean(body.requireSpanJunction),
    minFlankEachSide: Math.round(clampNum(body.minFlankEachSide, 2, 12, 4)),
    bisulphiteStrand: body.bisulphiteStrand === 'antisense' ? 'antisense' : 'sense',
    requireConverted3Prime: body.requireConverted3Prime !== false,
    maxCpgInPrimer: Math.round(clampNum(body.maxCpgInPrimer, 0, 5, 0)),
    excludeRepeats: body.excludeRepeats !== false,
    seqSpacing: Math.round(clampNum(body.seqSpacing, 150, 1200, 450)),
    seqBidirectional: Boolean(body.seqBidirectional),
    maxResults: Math.round(clampNum(body.maxResults, 1, 50, 20)),
  };

  if (params.minLength > params.maxLength) params.maxLength = params.minLength;
  if (params.minTm > params.maxTm) params.maxTm = params.minTm;
  if (params.minGc > params.maxGc) params.maxGc = params.minGc;
  if (params.minAmplicon > params.maxAmplicon) params.maxAmplicon = params.minAmplicon;

  return params;
}

export async function fetchEnzymesOfflineFirst(): Promise<RestrictionEnzyme[]> {
  if (shouldPreferLocalEngine()) {
    return RESTRICTION_ENZYMES;
  }
  try {
    const res = await fetch('/api/enzymes');
    if (!res.ok) return RESTRICTION_ENZYMES;
    const data = await res.json();
    return Array.isArray(data.enzymes) && data.enzymes.length > 0 ? data.enzymes : RESTRICTION_ENZYMES;
  } catch {
    return RESTRICTION_ENZYMES;
  }
}

export async function designPrimersOfflineFirst(payload: Partial<DesignParams>): Promise<DesignResponse> {
  const sanitized = sanitizeDesignParams(payload);

  if (shouldPreferLocalEngine()) {
    const localResult = runLocalDesign(sanitized);
    return {
      ...localResult,
      stats: {
        ...localResult.stats,
        engine: isStandaloneDesktopRuntime()
          ? 'OligoForge Standalone (Local ARM/Offline)'
          : 'OligoForge Offline Engine (Local Browser)',
      },
    };
  }

  try {
    const res = await fetch('/api/primers/design', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sanitized),
    });
    if (!res.ok) {
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        throw new Error(json.error || 'Primer design failed');
      }
      // Static / offline host returned HTML or 404 for /api/* -> compute locally
      const localResult = runLocalDesign(sanitized);
      return {
        ...localResult,
        stats: {
          ...localResult.stats,
          engine: 'OligoForge Offline Engine (Local Browser)',
        },
      };
    }
    return (await res.json()) as DesignResponse;
  } catch (err) {
    // Only rethrow explicit validation errors from the server; network failures run locally
    if (err instanceof TypeError) {
      const localResult = runLocalDesign(sanitized);
      return {
        ...localResult,
        stats: {
          ...localResult.stats,
          engine: 'OligoForge Offline Engine (Local Browser)',
        },
      };
    }
    throw err;
  }
}

export async function analyzePrimersOfflineFirst(
  forward: string,
  reverse: string | undefined,
  reaction: ReactionConditions
): Promise<StandaloneAnalysisResponse> {
  const cleanForward = forward.trim();
  if (cleanForward.replace(/[^a-zA-Z]/g, '').length < 6) {
    throw new Error('Forward primer must be at least 6 nucleotides.');
  }
  const cleanReaction = sanitizeReaction(reaction);

  if (shouldPreferLocalEngine()) {
    return runLocalAnalyze(cleanForward, reverse?.trim() || undefined, cleanReaction);
  }

  try {
    const res = await fetch('/api/primers/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        forward: cleanForward,
        reverse: reverse?.trim() || undefined,
        reaction: cleanReaction,
      }),
    });
    if (!res.ok) {
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        throw new Error(json.error || 'Primer analysis failed');
      }
      return runLocalAnalyze(cleanForward, reverse?.trim() || undefined, cleanReaction);
    }
    return (await res.json()) as StandaloneAnalysisResponse;
  } catch (err) {
    if (err instanceof TypeError) {
      return runLocalAnalyze(cleanForward, reverse?.trim() || undefined, cleanReaction);
    }
    throw err;
  }
}

export function detectRuntimeEnvironment(): {
  platform: 'macos-arm' | 'linux-arm' | 'ios' | 'other';
  platformLabel: string;
  isStandalone: boolean;
  isTauri: boolean;
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { platform: 'other', platformLabel: 'Desktop', isStandalone: false, isTauri: false };
  }

  const ua = navigator.userAgent.toLowerCase();
  const isTauri = '__TAURI_INTERNALS__' in window || '__TAURI__' in window || window.location.protocol === 'tauri:';
  const isStandalone =
    isTauri ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  if (/iphone|ipad|ipod/.test(ua)) {
    return { platform: 'ios', platformLabel: 'iPhone / iPad', isStandalone, isTauri };
  }
  if (/macintosh|mac os x/.test(ua)) {
    return { platform: 'macos-arm', platformLabel: 'macOS (Apple Silicon / Mac)', isStandalone, isTauri };
  }
  if (/linux/.test(ua) && (/aarch64|arm64|armv8/.test(ua) || !/android/.test(ua))) {
    return {
      platform: 'linux-arm',
      platformLabel: /aarch64|arm64|armv8/.test(ua) ? 'Ubuntu / Linux ARM64' : 'Ubuntu / Linux',
      isStandalone,
      isTauri,
    };
  }
  return { platform: 'other', platformLabel: 'Desktop / Web', isStandalone, isTauri };
}
