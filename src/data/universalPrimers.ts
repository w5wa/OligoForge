import type { UniversalPrimerDef } from '../types/primer';

// Canonical universal sequencing primers verified against Addgene's public sequencing guidelines
export const UNIVERSAL_SEQUENCING_PRIMERS: UniversalPrimerDef[] = [
  {
    id: 'm13f',
    name: 'M13 Forward (-21)',
    direction: 'forward',
    sequence: 'TGTAAAACGACGGCCAGT',
    targetNote: 'lacZ alpha region (pUC, TOPO, pCR vectors)',
  },
  {
    id: 'm13r',
    name: 'M13 Reverse',
    direction: 'reverse',
    sequence: 'CAGGAAACAGCTATGAC',
    targetNote: 'lacZ alpha reverse (pUC, TOPO, pCR vectors)',
  },
  {
    id: 't7',
    name: 'T7',
    direction: 'forward',
    sequence: 'TAATACGACTCACTATAGGG',
    targetNote: 'T7 RNA polymerase promoter (pET, pcDNA3.1)',
  },
  {
    id: 'sp6',
    name: 'SP6',
    direction: 'forward',
    sequence: 'ATTTAGGTGACACTATAG',
    targetNote: 'SP6 RNA polymerase promoter (pGEM, pCS2)',
  },
  {
    id: 'cmv-f',
    name: 'CMV-Forward',
    direction: 'forward',
    sequence: 'CGCAAATGGGCGGTAGGCGTG',
    targetNote: 'Human CMV immediate-early promoter (pcDNA, pEGFP)',
  },
  {
    id: 'hu6-f',
    name: 'hU6-F (LKO.1)',
    direction: 'forward',
    sequence: 'GACTATCATATGCTTACCGT',
    targetNote: 'Human U6 promoter (pX330, lentiCRISPR v2, shRNA)',
  },
  {
    id: 'bgh-r',
    name: 'BGH-rev',
    direction: 'reverse',
    sequence: 'TAGAAGGCACAGTCGAGG',
    targetNote: 'Bovine growth hormone terminator (pcDNA3.1, pAAV)',
  },
  {
    id: 'egfp-c',
    name: 'EGFP-C',
    direction: 'forward',
    sequence: 'CATGGTCCTGCTGGAGTTCGTG',
    targetNote: '3′ end of EGFP reading frame (C-terminal fusions)',
  },
  {
    id: 'egfp-n',
    name: 'EGFP-N',
    direction: 'reverse',
    sequence: 'CGTCGCCGTCCAGCTCGACCAG',
    targetNote: '5′ end of EGFP reading frame (N-terminal fusions)',
  },
];
