export type ColorThemeId = 'vibrant' | 'snapgene' | 'emerald' | 'obsidian';

export interface ColorPalette {
  id: ColorThemeId;
  label: string;
  swatch: string;
  isDark: boolean;
  fwd: string;
  fwdSoft: string;
  rev: string;
  revSoft: string;
  accent: string;
  cpg: string;
  junction: string;
  orf: string;
  startEnd: string;
  enzyme: string;
  gcLine: string;
}

export const COLOR_PALETTES: ColorPalette[] = [
  {
    id: 'vibrant',
    label: 'Vibrant Lab',
    swatch: '#2563EB',
    isDark: false,
    fwd: '#2563EB',
    fwdSoft: '#DBEAFE',
    rev: '#E11D48',
    revSoft: '#FFE4E6',
    accent: '#2563EB',
    cpg: '#0891B2',
    junction: '#D97706',
    orf: '#059669',
    startEnd: '#059669',
    enzyme: '#7C3AED',
    gcLine: '#0891B2',
  },
  {
    id: 'snapgene',
    label: 'SnapGene',
    swatch: '#0EA5E9',
    isDark: false,
    fwd: '#0284C7',
    fwdSoft: '#E0F2FE',
    rev: '#DC2626',
    revSoft: '#FEE2E2',
    accent: '#0284C7',
    cpg: '#9333EA',
    junction: '#CA8A04',
    orf: '#16A34A',
    startEnd: '#16A34A',
    enzyme: '#B45309',
    gcLine: '#9333EA',
  },
  {
    id: 'emerald',
    label: 'Bio-Emerald',
    swatch: '#0D9488',
    isDark: false,
    fwd: '#0D9488',
    fwdSoft: '#CCFBF1',
    rev: '#9333EA',
    revSoft: '#F3E8FF',
    accent: '#0D9488',
    cpg: '#2563EB',
    junction: '#EA580C',
    orf: '#15803D',
    startEnd: '#15803D',
    enzyme: '#C026D3',
    gcLine: '#2563EB',
  },
  {
    id: 'obsidian',
    label: 'Obsidian Dark',
    swatch: '#0F172A',
    isDark: true,
    fwd: '#38BDF8',
    fwdSoft: 'rgba(56, 189, 248, 0.22)',
    rev: '#FB7185',
    revSoft: 'rgba(251, 113, 133, 0.22)',
    accent: '#38BDF8',
    cpg: '#2DD4BF',
    junction: '#FBBF24',
    orf: '#34D399',
    startEnd: '#4ADE80',
    enzyme: '#C084FC',
    gcLine: '#2DD4BF',
  },
];

export function getPalette(id: ColorThemeId): ColorPalette {
  return COLOR_PALETTES.find((p) => p.id === id) ?? COLOR_PALETTES[0];
}
