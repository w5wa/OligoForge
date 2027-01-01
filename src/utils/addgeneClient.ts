import type { PlasmidRecord } from '../types/primer';
import { ADDGENE_STARTER_PLASMIDS } from '../data/addgenePlasmids';

const CACHE_KEY = 'oligoforge.plasmidCache.v1';

function isValidPlasmidRecord(item: unknown): item is PlasmidRecord {
  if (typeof item !== 'object' || item === null) return false;
  const p = item as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.length > 0 &&
    typeof p.name === 'string' &&
    typeof p.sequence === 'string' &&
    typeof p.lengthBp === 'number' &&
    Number.isFinite(p.lengthBp) &&
    Array.isArray(p.features)
  );
}

export function loadCachedPlasmids(): PlasmidRecord[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidPlasmidRecord) : [];
  } catch {
    return [];
  }
}

export function savePlasmidToCache(record: PlasmidRecord): PlasmidRecord[] {
  const existing = loadCachedPlasmids();
  const deduped = [record, ...existing.filter((p) => p.id !== record.id && !(record.addgeneId && p.addgeneId === record.addgeneId))];
  const trimmed = deduped.slice(0, 40);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota limits
  }
  return trimmed;
}

export function removeCachedPlasmid(id: string): PlasmidRecord[] {
  const next = loadCachedPlasmids().filter((p) => p.id !== id);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getAllAvailablePlasmids(): PlasmidRecord[] {
  const cached = loadCachedPlasmids();
  const starter = ADDGENE_STARTER_PLASMIDS.filter(
    (sp) => !cached.some((cp) => cp.id === sp.id || (sp.addgeneId && cp.addgeneId === sp.addgeneId && cp.sequenceVerified))
  );
  return [...cached, ...starter];
}

export interface AddgeneLookupResponse {
  record: PlasmidRecord | null;
  status: 'live' | 'cached' | 'starter' | 'offline-miss' | 'not-found';
  message: string;
}

export async function lookupAddgeneById(rawId: string): Promise<AddgeneLookupResponse> {
  const cleanId = rawId.replace(/[^0-9]/g, '');
  if (!/^\d{1,7}$/.test(cleanId)) {
    throw new Error('Enter a valid numeric Addgene ID (1–7 digits, e.g. 52961).');
  }
  const numericId = parseInt(cleanId, 10);

  // Check cached records first if offline
  const cachedMatch = loadCachedPlasmids().find((p) => p.addgeneId === numericId);
  const starterMatch = ADDGENE_STARTER_PLASMIDS.find((p) => p.addgeneId === numericId);

  if (import.meta.env.VITE_STATIC_HOST === 'true') {
    if (cachedMatch) {
      return { record: cachedMatch, status: 'cached', message: `Loaded Addgene #${numericId} from local cache.` };
    }
    if (starterMatch) {
      return { record: starterMatch, status: 'starter', message: `Loaded bundled Addgene #${numericId}.` };
    }
    return {
      record: null,
      status: 'offline-miss',
      message: `Live Addgene lookup requires the server. Download a .gb / .fasta file from Addgene and import it below.`,
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (cachedMatch) {
      return { record: cachedMatch, status: 'cached', message: `Offline mode — loaded Addgene #${numericId} from local cache.` };
    }
    if (starterMatch) {
      return { record: starterMatch, status: 'starter', message: `Offline mode — loaded bundled Addgene #${numericId}.` };
    }
    return {
      record: null,
      status: 'offline-miss',
      message: `You are offline and Addgene #${numericId} is not cached yet. Connect to look it up or import a .gb / .fasta file.`,
    };
  }

  try {
    const res = await fetch(`/api/addgene/${numericId}`);
    if (res.ok) {
      const json = await res.json();
      if (json.plasmid) {
        const rec = json.plasmid as PlasmidRecord;
        // Preserve bundled starter scaffold sequence if live endpoint returned metadata without full sequence
        const merged: PlasmidRecord =
          rec.sequence.length >= 20
            ? rec
            : starterMatch
              ? {
                  ...starterMatch,
                  ...rec,
                  sequence: starterMatch.sequence,
                  features: starterMatch.features,
                  lengthBp: starterMatch.lengthBp,
                  sequenceVerified: false,
                  cachedAt: new Date().toISOString(),
                }
              : {
                  ...rec,
                  cachedAt: new Date().toISOString(),
                };
        savePlasmidToCache(merged);
        return {
          record: merged,
          status: 'live',
          message: json.message || `Fetched Addgene #${numericId} and saved to offline cache.`,
        };
      }
    }
    // Graceful fallback to starter/cache when network proxy cannot reach Addgene
    if (cachedMatch) {
      return { record: cachedMatch, status: 'cached', message: `Live lookup unavailable — loaded Addgene #${numericId} from offline cache.` };
    }
    if (starterMatch) {
      return { record: starterMatch, status: 'starter', message: `Live lookup unavailable — loaded bundled Addgene #${numericId}.` };
    }
    const errBody = await res.json().catch(() => ({}));
    return {
      record: null,
      status: 'not-found',
      message: errBody.error || `Could not fetch Addgene #${numericId}. You can download its .gb/.fasta file from addgene.org/${numericId}/ and import it below.`,
    };
  } catch {
    if (cachedMatch) {
      return { record: cachedMatch, status: 'cached', message: `Loaded Addgene #${numericId} from offline cache.` };
    }
    if (starterMatch) {
      return { record: starterMatch, status: 'starter', message: `Loaded bundled Addgene #${numericId}.` };
    }
    return {
      record: null,
      status: 'offline-miss',
      message: `Live Addgene lookup is unreachable right now. Import a downloaded .gb / .fasta file to work offline.`,
    };
  }
}
