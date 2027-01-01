import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  analyzeSequenceOnly,
  analyzeStandalonePrimers,
  designPrimers,
  RESTRICTION_ENZYMES,
} from './server/primerEngine.js';
import type { DesignParams, PlasmidRecord, ReactionConditions } from './src/types/primer.js';
import { parseSequenceFile } from './src/utils/genbankParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '2mb' }));

const ALLOWED_MODES = new Set<DesignParams['mode']>(['standard', 'realtime', 'bisulphite', 'sequencing']);
const MAX_SEQUENCE_CHARS = 250_000;
const MAX_GENOMIC_CHARS = 500_000;

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', engine: 'typescript-perlprimer', runtime: process.version });
});

app.get('/api/enzymes', (_req, res) => {
  res.json({ enzymes: RESTRICTION_ENZYMES });
});

app.post('/api/sequence/analyze', (req, res) => {
  try {
    const body = req.body ?? {};
    const sequence = typeof body.sequence === 'string' ? body.sequence : '';
    const name = typeof body.name === 'string' ? body.name.slice(0, 160) : 'Target sequence';
    const genomicSequence = typeof body.genomicSequence === 'string' ? body.genomicSequence : undefined;
    if (sequence.length > MAX_SEQUENCE_CHARS) {
      res.status(400).json({ error: `Sequence exceeds ${MAX_SEQUENCE_CHARS.toLocaleString()} character limit.` });
      return;
    }
    if (genomicSequence && genomicSequence.length > MAX_GENOMIC_CHARS) {
      res.status(400).json({ error: `Genomic sequence exceeds ${MAX_GENOMIC_CHARS.toLocaleString()} character limit.` });
      return;
    }
    const mode = ALLOWED_MODES.has(body.mode) ? body.mode : 'standard';
    const bisulphiteStrand = body.bisulphiteStrand === 'antisense' ? 'antisense' : 'sense';
    const junctions = Array.isArray(body.junctions) ? body.junctions.map(Number).filter(Number.isFinite) : [];
    const analysis = analyzeSequenceOnly(sequence, name, genomicSequence, junctions, mode, bisulphiteStrand);
    res.json(analysis);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid sequence payload' });
  }
});

app.post('/api/primers/design', (req, res) => {
  try {
    const body = req.body as Partial<DesignParams>;
    if (!body || typeof body.sequence !== 'string' || body.sequence.trim().length < 20) {
      res.status(400).json({ error: 'Please provide a nucleotide sequence of at least 20 bp.' });
      return;
    }
    if (body.sequence.length > MAX_SEQUENCE_CHARS) {
      res.status(400).json({ error: `Sequence exceeds ${MAX_SEQUENCE_CHARS.toLocaleString()} character limit.` });
      return;
    }
    if (typeof body.genomicSequence === 'string' && body.genomicSequence.length > MAX_GENOMIC_CHARS) {
      res.status(400).json({ error: `Genomic sequence exceeds ${MAX_GENOMIC_CHARS.toLocaleString()} character limit.` });
      return;
    }

    const safeMode: DesignParams['mode'] = body.mode && ALLOWED_MODES.has(body.mode) ? body.mode : 'standard';
    const params: DesignParams = {
      mode: safeMode,
      sequence: body.sequence,
      sequenceName: typeof body.sequenceName === 'string' ? body.sequenceName.slice(0, 160) : 'Target sequence',
      genomicSequence: typeof body.genomicSequence === 'string' ? body.genomicSequence : undefined,
      reaction: {
        monovalent_mM: clampNum(body.reaction?.monovalent_mM, 0, 1000, 50),
        mg_mM: clampNum(body.reaction?.mg_mM, 0, 20, 1.5),
        dntp_mM: clampNum(body.reaction?.dntp_mM, 0, 10, 0.2),
        primer_nM: clampNum(body.reaction?.primer_nM, 1, 5000, 200),
        dmso_pct: clampNum(body.reaction?.dmso_pct, 0, 20, 0),
      },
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
      junctions: Array.isArray(body.junctions) ? body.junctions.map(Number).filter((n) => Number.isFinite(n) && n > 0) : [],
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

    const result = designPrimers(params);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Primer design failed' });
  }
});

app.post('/api/primers/analyze', (req, res) => {
  try {
    const body = req.body ?? {};
    const forward = typeof body.forward === 'string' ? body.forward.trim() : '';
    const reverse = typeof body.reverse === 'string' ? body.reverse.trim() : undefined;
    if (forward.length > 500 || (reverse && reverse.length > 500)) {
      res.status(400).json({ error: 'Primer sequences must be 500 nucleotides or shorter.' });
      return;
    }
    if (forward.replace(/[^a-zA-Z]/g, '').length < 6) {
      res.status(400).json({ error: 'Forward primer must be at least 6 nucleotides.' });
      return;
    }
    const reaction: ReactionConditions = {
      monovalent_mM: clampNum(body.reaction?.monovalent_mM, 0, 1000, 50),
      mg_mM: clampNum(body.reaction?.mg_mM, 0, 20, 1.5),
      dntp_mM: clampNum(body.reaction?.dntp_mM, 0, 10, 0.2),
      primer_nM: clampNum(body.reaction?.primer_nM, 1, 5000, 200),
      dmso_pct: clampNum(body.reaction?.dmso_pct, 0, 20, 0),
    };
    const result = analyzeStandalonePrimers(forward, reverse, reaction);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Primer analysis failed' });
  }
});

const ALLOWED_ADDGENE_HOSTS = new Set(['www.addgene.org', 'sequences.addgene.org']);

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&nbsp;/g, ' ');
}

function stripTagsToText(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function extractAddgeneField(html: string, labelPattern: string): string {
  const re = new RegExp(
    `<(?:div|span)[^>]*class="[^"]*field-label[^"]*"[^>]*>\\s*(?:${labelPattern})\\s*<\\/(?:div|span)>([\\s\\S]*?)<\\/(?:li|div\\s*class="field")>`,
    'i'
  );
  const m = html.match(re);
  if (!m) return '';
  return stripTagsToText(m[1]).replace(/\s+/g, ' ').trim();
}

function extractAddgeneFieldStrict(html: string, labelPattern: string): string {
  const re = new RegExp(
    `<(?:div|span)[^>]*class="[^"]*field-label[^"]*"[^>]*>\\s*(?:${labelPattern})\\s*<\\/(?:div|span)>([\\s\\S]{0,900}?)<\\/li>`,
    'i'
  );
  const m = html.match(re);
  if (!m) return '';
  return stripTagsToText(m[1]).replace(/\s+/g, ' ').trim();
}

function unescapeJsUnicode(raw: string): string {
  return raw.replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

async function fetchAllowlistedAddgene(
  initialUrl: string,
  headers: Record<string, string>,
  maxBytes = 1_500_000
): Promise<{ ok: boolean; status: number; text: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop < 3; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !ALLOWED_ADDGENE_HOSTS.has(parsed.hostname)) {
      throw new Error('Blocked redirect outside allowlisted Addgene HTTPS hosts.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(parsed.toString(), {
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) return { ok: false, status: resp.status, text: '' };
        currentUrl = new URL(loc, parsed.toString()).toString();
        continue;
      }
      const reader = resp.body?.getReader();
      if (!reader) return { ok: resp.ok, status: resp.status, text: '' };
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            return { ok: false, status: 413, text: '' };
          }
          chunks.push(value);
        }
      }
      const decoder = new TextDecoder('utf-8', { fatal: false });
      const text = chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode();
      return { ok: resp.ok, status: resp.status, text };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: 508, text: '' };
}

function mapAddgeneFeatureType(rawType: string, rawName: string): PlasmidRecord['features'][number]['type'] {
  const t = rawType.toLowerCase();
  const n = rawName.toLowerCase();
  if (t.includes('promoter') || /\b(cmv|u6|t7|sp6|lac|cag|cbh|ef1|hpgk|pgk)\b/.test(n)) return 'promoter';
  if (t.includes('rep_origin') || /\b(ori|puc|col ?e1|f1|sv40 ori)\b/.test(n)) return 'origin';
  if (t.includes('terminator') || /poly ?a|bgh|wpre|terminat/.test(n)) return 'terminator';
  if (t.includes('ltr') || /\b(ltr|itr)\b/.test(n)) return 'ltr';
  if (/amp|kan|puro|neo|hygro|chlor|spec|zeo|blasti|resistance/.test(n)) return 'resistance';
  if (/egfp|gfp|mcherry|yfp|rfp|tdtomato|venus|bfp|cfp|mscarlet/.test(n)) return 'reporter';
  if (/grna|sgrna|scaffold|crispr/.test(n)) return 'grna';
  if (/\bmcs\b|multiple cloning|polylinker/.test(n)) return 'mcs';
  return 'cds';
}

function extractSequenceFromSnapGeneLines(linesData: unknown): string {
  if (!Array.isArray(linesData)) return '';
  const chunks: string[] = [];
  for (const line of linesData) {
    const content = typeof line === 'object' && line !== null && 'content' in line
      ? String((line as { content?: unknown }).content ?? '')
      : '';
    if (!content) continue;
    // In Addgene's public SnapGene SVG lines, DNA strands use single lowercase [acgtn] chars
    // while amino acid translation rows use uppercase letters.
    const matches = [...content.matchAll(/<text[^>]*\bx="([^"]*)"[^>]*\by="([^"]*)"[^>]*>([acgtn])<\/text>/g)];
    if (!matches.length) continue;
    let minY = Infinity;
    for (const m of matches) {
      const y = Number(m[2]);
      if (Number.isFinite(y) && y < minY) minY = y;
    }
    const topStrand = matches
      .filter((m) => Number(m[2]) === minY)
      .sort((a, b) => Number(a[1]) - Number(b[1]))
      .map((m) => m[3])
      .join('')
      .toUpperCase();
    chunks.push(topStrand);
  }
  const combined = chunks.join('');
  return combined.length <= MAX_SEQUENCE_CHARS ? combined : '';
}

function extractFeaturesFromAddgeneJson(featuresData: unknown, maxLen: number): PlasmidRecord['features'] {
  if (typeof featuresData !== 'object' || featuresData === null) return [];
  const rawList = (featuresData as { features?: unknown }).features;
  if (!Array.isArray(rawList)) return [];
  const out: PlasmidRecord['features'] = [];
  for (const item of rawList.slice(0, 60)) {
    if (typeof item !== 'object' || item === null) continue;
    const f = item as {
      name?: unknown;
      type?: unknown;
      rangeBegin?: unknown;
      rangeEnd?: unknown;
      direction?: unknown;
    };
    const start = Number(f.rangeBegin);
    const end = Number(f.rangeEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start <= 0 || end <= 0) continue;
    const name = stripTagsToText(String(f.name ?? 'Feature')).slice(0, 60) || 'Feature';
    const rawType = String(f.type ?? '');
    const strand: 1 | -1 = String(f.direction ?? '').toLowerCase().includes('reverse') ? -1 : 1;
    out.push({
      name,
      type: mapAddgeneFeatureType(rawType, name),
      start: Math.min(Math.round(start), maxLen),
      end: Math.min(Math.round(end), maxLen),
      strand,
    });
  }
  return out;
}

function extractAllowedSequenceAssetUrl(seqPageHtml: string, key: 'features' | 'sequence_lines' | 'genbank'): URL | null {
  const re = new RegExp(`\\b${key}\\s*:\\s*["'](https:[^"']+)["']`, 'i');
  const m = seqPageHtml.match(re);
  if (!m) return null;
  try {
    const parsed = new URL(unescapeJsUnicode(m[1]));
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'sequences.addgene.org') return null;
    return parsed;
  } catch {
    return null;
  }
}

function inferPlasmidFamily(name: string, purpose: string): PlasmidRecord['family'] {
  const haystack = `${name} ${purpose}`;
  if (/crispr|cas9|grna|sgrna|cpf1|cas12|cas13/i.test(haystack)) return 'crispr';
  if (/egfp|gfp|mcherry|yfp|rfp|tdtomato|venus|bfp|cfp|mscarlet|reporter/i.test(name)) return 'reporter';
  if (/pspax2|pmd2|paav|packaging|envelope|vsv-?g|gag-?pol/i.test(haystack)) return 'packaging';
  if (/^puc|^pet|^pcdna|cloning vector|empty backbone/i.test(haystack)) return 'cloning';
  return 'custom';
}

app.get('/api/addgene/:id', async (req, res) => {
  const rawId = String(req.params.id ?? '').trim();
  if (!/^\d{1,7}$/.test(rawId)) {
    res.status(400).json({ error: 'Addgene ID must be a numeric identifier (1–7 digits).' });
    return;
  }
  const addgeneId = parseInt(rawId, 10);
  const htmlHeaders = {
    'User-Agent': 'OligoForge-PrimerWorkbench/1.0',
    Accept: 'text/html,application/xhtml+xml',
  };

  try {
    // 1. Fetch public Addgene plasmid HTML page (no API key needed)
    const pageResp = await fetchAllowlistedAddgene(`https://www.addgene.org/${addgeneId}/`, htmlHeaders);
    if (!pageResp.ok || !pageResp.text) {
      res.status(pageResp.status === 404 ? 404 : 502).json({
        error: `Addgene #${addgeneId} could not be fetched (HTTP ${pageResp.status}). You can download its .gb or .fasta file from addgene.org/${addgeneId}/ and import it offline.`,
      });
      return;
    }

    const html = pageResp.text;
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rawTitle = titleMatch ? stripTagsToText(titleMatch[1]) : `Addgene #${addgeneId}`;
    const cleanName =
      rawTitle
        .replace(/^Addgene:\s*/i, '')
        .replace(/\s*\|\s*Addgene.*$/i, '')
        .trim()
        .slice(0, 120) || `Addgene #${addgeneId}`;

    const purpose =
      extractAddgeneFieldStrict(html, 'Purpose') ||
      extractAddgeneField(html, 'Purpose') ||
      'Metadata retrieved from public Addgene HTML plasmid page.';
    const depositor = extractAddgeneFieldStrict(html, 'Depositing Lab') || undefined;
    const resistance =
      extractAddgeneFieldStrict(html, 'Bacterial Resistance\\(s\\)|Bacterial Resistance') ||
      'See Addgene record';
    const mammalianSelection =
      extractAddgeneFieldStrict(html, 'Selectable markers?|Mammalian Selection') || undefined;

    const totalSizeRaw =
      extractAddgeneFieldStrict(html, 'Total plasmid size\\s*\\(bp\\)|Total plasmid size') ||
      extractAddgeneFieldStrict(html, 'Backbone size\\s*\\(bp\\)|Backbone size');
    let lengthBp = 0;
    const numSizeMatch = totalSizeRaw.match(/([\d,]{3,7})/);
    if (numSizeMatch) {
      lengthBp = parseInt(numSizeMatch[1].replace(/,/g, ''), 10);
    } else {
      const plainFallback = stripTagsToText(html);
      const fallbackMatch = plainFallback.match(/(?:Total plasmid size|Backbone size|Vector size)[:\s]+([\d,]+)\s*bp/i);
      if (fallbackMatch) lengthBp = parseInt(fallbackMatch[1].replace(/,/g, ''), 10);
    }

    // 2. Fetch public /sequences/ HTML page and extract full verified sequence + features
    let fullSequence = '';
    let fullFeatures: PlasmidRecord['features'] = [];
    let fullTopology: PlasmidRecord['topology'] = 'circular';

    try {
      const seqListResp = await fetchAllowlistedAddgene(
        `https://www.addgene.org/${addgeneId}/sequences/`,
        htmlHeaders
      );
      if (seqListResp.ok && seqListResp.text) {
        const verifiedSection = seqListResp.text.match(/id="addgene-full"[\s\S]*?<\/section>/i)?.[0] ?? '';
        const seqIdMatch =
          verifiedSection.match(/\/browse\/sequence\/(\d{1,8})\//) ??
          seqListResp.text.match(/\/browse\/sequence\/(\d{1,8})\//);

        if (seqIdMatch && /^\d{1,8}$/.test(seqIdMatch[1])) {
          const seqPageResp = await fetchAllowlistedAddgene(
            `https://www.addgene.org/browse/sequence/${seqIdMatch[1]}/`,
            htmlHeaders
          );
          if (seqPageResp.ok && seqPageResp.text) {
            const seqLinesUrl = extractAllowedSequenceAssetUrl(seqPageResp.text, 'sequence_lines');
            const featuresUrl = extractAllowedSequenceAssetUrl(seqPageResp.text, 'features');
            const gbkUrl = extractAllowedSequenceAssetUrl(seqPageResp.text, 'genbank');

            // First try direct .gbk if present on sequences.addgene.org
            if (gbkUrl && gbkUrl.pathname.toLowerCase().endsWith('.gbk')) {
              const gbkResp = await fetchAllowlistedAddgene(
                gbkUrl.toString(),
                { 'User-Agent': 'OligoForge-PrimerWorkbench/1.0', Accept: 'text/plain,*/*' },
                2_000_000
              );
              if (gbkResp.ok && gbkResp.text && /^LOCUS\s+/m.test(gbkResp.text)) {
                const parsed = parseSequenceFile(`addgene-${addgeneId}.gbk`, gbkResp.text);
                fullSequence = parsed.sequence;
                fullFeatures = parsed.features;
                fullTopology = parsed.topology;
              }
            }

            // Otherwise extract exact nucleotides and features from Addgene's public HTML viewer data
            if (fullSequence.length < 20 && seqLinesUrl && seqLinesUrl.pathname.toLowerCase().endsWith('.json')) {
              const linesResp = await fetchAllowlistedAddgene(
                seqLinesUrl.toString(),
                { 'User-Agent': 'OligoForge-PrimerWorkbench/1.0', Accept: 'application/json' },
                20_000_000
              );
              if (linesResp.ok && linesResp.text) {
                const linesJson = JSON.parse(linesResp.text);
                fullSequence = extractSequenceFromSnapGeneLines(linesJson);
              }
            }

            if (fullSequence.length >= 20 && fullFeatures.length === 0 && featuresUrl && featuresUrl.pathname.toLowerCase().endsWith('.json')) {
              const featResp = await fetchAllowlistedAddgene(
                featuresUrl.toString(),
                { 'User-Agent': 'OligoForge-PrimerWorkbench/1.0', Accept: 'application/json' },
                20_000_000
              );
              if (featResp.ok && featResp.text) {
                const featJson = JSON.parse(featResp.text);
                fullFeatures = extractFeaturesFromAddgeneJson(featJson, fullSequence.length);
              }
            }
          }
        }
      }
    } catch {
      // Keep HTML metadata if sequence subpage or asset JSON is unavailable
    }

    const hasFullSeq = fullSequence.length >= 20;
    const family = inferPlasmidFamily(cleanName, purpose);
    const plasmid: PlasmidRecord = {
      id: `addgene-${addgeneId}`,
      addgeneId,
      name: cleanName,
      family,
      topology: fullTopology,
      lengthBp: hasFullSeq ? fullSequence.length : (Number.isFinite(lengthBp) ? lengthBp : 0),
      bacterialResistance: resistance.slice(0, 80),
      mammalianSelection: mammalianSelection?.slice(0, 60),
      purpose: purpose.slice(0, 260),
      depositor: depositor?.slice(0, 80),
      sequence: hasFullSeq ? fullSequence : '',
      sequenceVerified: hasFullSeq,
      features: hasFullSeq ? fullFeatures : [],
      source: 'addgene-live',
      cachedAt: new Date().toISOString(),
      sourceUrl: `https://www.addgene.org/${addgeneId}/`,
    };

    res.json({
      plasmid,
      message: hasFullSeq
        ? `Fetched Addgene #${addgeneId} (${plasmid.lengthBp.toLocaleString()} bp, ${plasmid.features.length} features) from public HTML and cached offline.`
        : `Retrieved Addgene #${addgeneId} metadata from public HTML and cached it offline. Attach its .gb/.fasta file from addgene.org/${addgeneId}/ to inspect the full sequence.`,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error
        ? `Unable to reach Addgene (${err.name === 'AbortError' ? 'timeout' : err.message}). Use a cached plasmid or import .gb/.fasta.`
        : 'Unable to reach Addgene right now.',
    });
  }
});

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`OligoForge server running on http://localhost:${port}`);
  });
}

startServer();
