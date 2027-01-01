import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  analyzeSequenceOnly,
  analyzeStandalonePrimers,
  designPrimers,
  RESTRICTION_ENZYMES,
} from './server/primerEngine.js';
import type { DesignParams, ReactionConditions } from './src/types/primer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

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
    const name = typeof body.name === 'string' ? body.name : 'Target sequence';
    const genomicSequence = typeof body.genomicSequence === 'string' ? body.genomicSequence : undefined;
    const mode = body.mode ?? 'standard';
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

    const params: DesignParams = {
      mode: body.mode ?? 'standard',
      sequence: body.sequence,
      sequenceName: body.sequenceName ?? 'Target sequence',
      genomicSequence: body.genomicSequence,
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
