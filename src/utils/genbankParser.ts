import type { PlasmidFeature, PlasmidFeatureType, PlasmidRecord, PlasmidTopology } from '../types/primer';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function mapFeatureType(key: string, label: string): PlasmidFeatureType {
  const k = key.toLowerCase();
  const l = label.toLowerCase();
  if (k === 'promoter' || l.includes('promoter') || l.includes('cmv') || l.includes('u6') || l.includes('cag') || l.includes('efs')) {
    return 'promoter';
  }
  if (k === 'rep_origin' || l.includes('ori') || l.includes('colE1') || l.includes('pmb1')) {
    return 'origin';
  }
  if (k === 'terminator' || k === 'polya_signal' || l.includes('poly(a)') || l.includes('polya') || l.includes('wpre') || l.includes('terminator')) {
    return 'terminator';
  }
  if (k === 'ltr' || l.includes('ltr') || l.includes('itr')) {
    return 'ltr';
  }
  if (l.includes('mcs') || l.includes('polylinker') || k === 'misc_binding') {
    return 'mcs';
  }
  if (l.includes('grna') || l.includes('sgrna') || l.includes('guide')) {
    return 'grna';
  }
  if (l.includes('ampr') || l.includes('kanr') || l.includes('puror') || l.includes('neor') || l.includes('hygr') || l.includes('specr') || l.includes('blastr') || l.includes('resistance')) {
    return 'resistance';
  }
  if (l.includes('gfp') || l.includes('mcherry') || l.includes('rfp') || l.includes('yfp') || l.includes('lacz') || l.includes('luciferase')) {
    return 'reporter';
  }
  return 'cds';
}

function parseLocation(loc: string): { start: number; end: number; strand: 1 | -1 } | null {
  const strand: 1 | -1 = loc.trim().startsWith('complement(') ? -1 : 1;
  const nums = loc.match(/\d+/g);
  if (!nums || nums.length < 2) return null;
  const start = parseInt(nums[0], 10);
  const end = parseInt(nums[nums.length - 1], 10);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start <= 0 || end <= 0) return null;
  return { start: Math.min(start, end), end: Math.max(start, end), strand };
}

export function parseSequenceFile(filename: string, rawText: string): PlasmidRecord {
  if (rawText.length > MAX_IMPORT_BYTES) {
    throw new Error('File exceeds the 5 MB safety limit.');
  }
  const text = rawText.replace(/\r\n/g, '\n');
  const trimmed = text.trim();
  if (!trimmed) throw new Error('The selected file is empty.');

  // GenBank format detection
  if (/^LOCUS\s+/m.test(trimmed) && /^ORIGIN/m.test(trimmed)) {
    return parseGenBank(filename, trimmed);
  }

  // FASTA or plain DNA
  return parseFastaOrPlain(filename, trimmed);
}

function parseGenBank(filename: string, text: string): PlasmidRecord {
  const locusMatch = text.match(/^LOCUS\s+(\S+)\s+(\d+)\s*bp(?:\s+\S+)?\s*(linear|circular)?/im);
  const defMatch = text.match(/^DEFINITION\s+(.+?)(?=\n[A-Z]{3,}\b)/ms);
  const baseName = locusMatch?.[1] && locusMatch[1] !== 'Exported'
    ? locusMatch[1]
    : filename.replace(/\.(gb|gbk|genbank|txt)$/i, '');
  const topology: PlasmidTopology = locusMatch?.[3]?.toLowerCase() === 'linear' ? 'linear' : 'circular';
  const definition = defMatch ? defMatch[1].replace(/\s+/g, ' ').trim() : 'Imported GenBank plasmid record';

  // Extract ORIGIN DNA sequence
  const originIdx = text.search(/^ORIGIN\b/m);
  const originBlock = originIdx >= 0 ? text.slice(originIdx) : '';
  const endIdx = originBlock.indexOf('//');
  const seqRaw = (endIdx >= 0 ? originBlock.slice(0, endIdx) : originBlock).replace(/^ORIGIN[^\n]*\n?/, '');
  const sequence = seqRaw.replace(/[^a-zA-Z]/g, '').toUpperCase().replace(/[^ACGTN]/g, 'N');
  if (sequence.length < 20) {
    throw new Error('No valid nucleotide sequence found in GenBank ORIGIN section.');
  }

  // Parse FEATURES table safely
  const featStart = text.search(/^FEATURES\s+/m);
  const features: PlasmidFeature[] = [];
  if (featStart >= 0 && originIdx > featStart) {
    const featText = text.slice(featStart, originIdx);
    const lines = featText.split('\n').slice(1);
    let currentKey = '';
    let currentLoc = '';
    let currentLabel = '';
    let currentNote = '';

    const flush = () => {
      if (!currentKey || currentKey === 'source') return;
      const parsed = parseLocation(currentLoc);
      if (!parsed) return;
      const label = currentLabel || currentKey;
      features.push({
        name: label.slice(0, 60),
        type: mapFeatureType(currentKey, label),
        start: Math.min(parsed.start, sequence.length),
        end: Math.min(parsed.end, sequence.length),
        strand: parsed.strand,
        note: currentNote ? currentNote.slice(0, 120) : undefined,
      });
    };

    for (const line of lines) {
      const entry = line.match(/^ {5}([A-Za-z_'-]+)\s+(.+)$/);
      if (entry) {
        flush();
        currentKey = entry[1];
        currentLoc = entry[2].trim();
        currentLabel = '';
        currentNote = '';
        continue;
      }
      if (/^ {21}\//.test(line)) {
        const qual = line.trim().match(/^\/([a-zA-Z_]+)="?([^"]*)"?$/);
        if (qual) {
          const [, k, v] = qual;
          if ((k === 'label' || k === 'gene' || k === 'product') && !currentLabel) currentLabel = v;
          if (k === 'note' && !currentNote) currentNote = v;
        }
      }
    }
    flush();
  }

  // Attempt to guess antibiotic resistance from feature labels
  const resHits = features.filter((f) => f.type === 'resistance').map((f) => f.name);
  const resistance = resHits.length > 0 ? resHits.slice(0, 2).join(' / ') : 'See GenBank notes';

  // Detect Addgene ID if present inside definition or filename
  const idMatch = (definition + ' ' + filename).match(/addgene[\s#_-]*(\d{3,7})/i);

  return {
    id: `import-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    addgeneId: idMatch ? parseInt(idMatch[1], 10) : undefined,
    name: baseName.slice(0, 80),
    family: 'custom',
    topology,
    lengthBp: sequence.length,
    bacterialResistance: resistance,
    purpose: definition.slice(0, 220),
    sequence,
    sequenceVerified: true,
    features: features.slice(0, 60),
    source: 'genbank-import',
    cachedAt: new Date().toISOString(),
  };
}

function parseFastaOrPlain(filename: string, text: string): PlasmidRecord {
  const lines = text.split('\n');
  const header = lines.find((l) => l.trim().startsWith('>'));
  const bodyLines = lines.filter((l) => !l.trim().startsWith('>'));
  const sequence = bodyLines.join('').replace(/[^a-zA-Z]/g, '').toUpperCase().replace(/[^ACGTN]/g, 'N');
  if (sequence.length < 20) {
    throw new Error('Sequence must contain at least 20 nucleotides (A, C, G, T, N).');
  }
  const name = header
    ? header.replace(/^>/, '').trim().slice(0, 80)
    : filename.replace(/\.(fasta|fa|fna|seq|txt)$/i, '').slice(0, 80);

  return {
    id: `import-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: name || 'Imported Plasmid',
    family: 'custom',
    topology: 'circular',
    lengthBp: sequence.length,
    bacterialResistance: 'Not specified',
    purpose: 'Imported FASTA sequence (attach a .gb file for full feature annotations).',
    sequence,
    sequenceVerified: true,
    features: [],
    source: 'genbank-import',
    cachedAt: new Date().toISOString(),
  };
}
