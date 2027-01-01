import type { RestrictionEnzyme } from '../types/primer';

interface RawEnzymeDef {
  name: string;
  site: string;
  cutDiagram: string;
  stickyEnd: string;
  overhangType: '5prime' | '3prime' | 'blunt';
  clamp: string;
  concreteSite?: string;
  tempC?: number;
  buffer?: string;
}

const RAW_ENZYMES: RawEnzymeDef[] = [
  { name: 'AatII', site: 'GACGTC', cutDiagram: 'GACGT^C', stickyEnd: "3' ACGT", overhangType: '3prime', clamp: 'CG' },
  { name: 'AccI', site: 'GTMKAC', cutDiagram: 'GT^MKAC', stickyEnd: "5' MK (2 nt)", overhangType: '5prime', clamp: 'CG', concreteSite: 'GTCTAC' },
  { name: 'AccII', site: 'CGCG', cutDiagram: 'CG^CG', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GC' },
  { name: 'AccIII', site: 'TCCGGA', cutDiagram: 'T^CCGGA', stickyEnd: "5' CCGG", overhangType: '5prime', clamp: 'CG' },
  { name: 'Acc65I', site: 'GGTACC', cutDiagram: 'G^GTACC', stickyEnd: "5' GTAC", overhangType: '5prime', clamp: 'CGG' },
  { name: 'AfaI', site: 'GTAC', cutDiagram: 'GT^AC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'AflII', site: 'CTTAAG', cutDiagram: 'C^TTAAG', stickyEnd: "5' TTAA", overhangType: '5prime', clamp: 'GCG' },
  { name: 'AgeI', site: 'ACCGGT', cutDiagram: 'A^CCGGT', stickyEnd: "5' CCGG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'AluI', site: 'AGCT', cutDiagram: 'AG^CT', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'Aor13HI', site: 'TCCGGA', cutDiagram: 'T^CCGGA', stickyEnd: "5' CCGG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'Aor51HI', site: 'AGCGCT', cutDiagram: 'AGC^GCT', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'ApaI', site: 'GGGCCC', cutDiagram: 'GGGCC^C', stickyEnd: "3' GGCC", overhangType: '3prime', clamp: 'TTA' },
  { name: 'ApaLI', site: 'GTGCAC', cutDiagram: 'G^TGCAC', stickyEnd: "5' TGCA", overhangType: '5prime', clamp: 'ATA' },
  { name: 'AseI', site: 'ATTAAT', cutDiagram: 'AT^TAAT', stickyEnd: "5' TA", overhangType: '5prime', clamp: 'GCG' },
  { name: 'AvaI', site: 'CYCGRG', cutDiagram: 'C^YCGRG', stickyEnd: "5' YCGR", overhangType: '5prime', clamp: 'CCG', concreteSite: 'CTCGAG' },
  { name: 'AvaII', site: 'GGWCC', cutDiagram: 'G^GWCC', stickyEnd: "5' GWC", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GGACC' },
  { name: 'BalI', site: 'TGGCCA', cutDiagram: 'TGG^CCA', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'BamHI', site: 'GGATCC', cutDiagram: 'G^GATCC', stickyEnd: "5' GATC", overhangType: '5prime', clamp: 'CG' },
  { name: 'BanII', site: 'GRGCYC', cutDiagram: 'GRGCY^C', stickyEnd: "3' RGCY", overhangType: '3prime', clamp: 'GCG', concreteSite: 'GAGCTC' },
  { name: 'BbeI', site: 'GGCGCC', cutDiagram: 'GGCGC^C', stickyEnd: "3' GCGC", overhangType: '3prime', clamp: 'GCG' },
  { name: 'BclI', site: 'TGATCA', cutDiagram: 'T^GATCA', stickyEnd: "5' GATC", overhangType: '5prime', clamp: 'GCG' },
  { name: 'BcnI', site: 'CCSGG', cutDiagram: 'CC^SGG', stickyEnd: "5' S (1 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CCCGG' },
  { name: 'BglI', site: 'GCCNNNNNGGC', cutDiagram: 'GCCNNNN^NGGC', stickyEnd: "3' NNN (3 nt)", overhangType: '3prime', clamp: 'GCG', concreteSite: 'GCCAAGCTTGGC' },
  { name: 'BglII', site: 'AGATCT', cutDiagram: 'A^GATCT', stickyEnd: "5' GATC", overhangType: '5prime', clamp: 'GAA' },
  { name: 'BlnI', site: 'CCTAGG', cutDiagram: 'C^CTAGG', stickyEnd: "5' CTAG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'BmeT110I', site: 'CYCGRG', cutDiagram: 'C^YCGRG', stickyEnd: "5' YCGR", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CTCGAG' },
  { name: 'BmgT120I', site: 'GGNCC', cutDiagram: 'G^GNCC', stickyEnd: "5' GNC", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GGACC' },
  { name: 'Bpu1102I', site: 'GCTNAGC', cutDiagram: 'GC^TNAGC', stickyEnd: "5' TNA (3 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GCTAAGC' },
  { name: 'Bsp1407I', site: 'TGTACA', cutDiagram: 'T^GTACA', stickyEnd: "5' GTAC", overhangType: '5prime', clamp: 'GCG' },
  { name: 'BspT104I', site: 'TTCGAA', cutDiagram: 'TT^CGAA', stickyEnd: "5' CG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'BspT107I', site: 'GGYRCC', cutDiagram: 'G^GYRCC', stickyEnd: "5' GYRC", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GGTACC' },
  { name: 'BssHII', site: 'GCGCGC', cutDiagram: 'G^CGCGC', stickyEnd: "5' CGCG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'BstEII', site: 'GGTNACC', cutDiagram: 'G^GTNACC', stickyEnd: "5' GTNAC (5 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GGTAACC' },
  { name: 'BstPI', site: 'GGTNACC', cutDiagram: 'G^GTNACC', stickyEnd: "5' GTNAC (5 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GGTAACC' },
  { name: 'BstXI', site: 'CCANNNNNNTGG', cutDiagram: 'CCANNNNN^NTGG', stickyEnd: "3' NNNN (4 nt)", overhangType: '3prime', clamp: 'GCG', concreteSite: 'CCACGTAGCTGG' },
  { name: 'Cfr10I', site: 'RCCGGY', cutDiagram: 'R^CCGGY', stickyEnd: "5' CCGG", overhangType: '5prime', clamp: 'GCG', concreteSite: 'ACCGGT' },
  { name: 'ClaI', site: 'ATCGAT', cutDiagram: 'AT^CGAT', stickyEnd: "5' CG", overhangType: '5prime', clamp: 'CCA' },
  { name: 'CpoI', site: 'CGGWCCG', cutDiagram: 'CG^GWCCG', stickyEnd: "5' GWC (3 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CGGACCG' },
  { name: 'DdeI', site: 'CTNAG', cutDiagram: 'C^TNAG', stickyEnd: "5' TNA (3 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CTAAG' },
  { name: 'DpnI', site: 'GATC', cutDiagram: 'GA^TC', stickyEnd: 'Blunt (m6A)', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'DraI', site: 'TTTAAA', cutDiagram: 'TTT^AAA', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'EaeI', site: 'YGGCCR', cutDiagram: 'Y^GGCCR', stickyEnd: "5' GGCC", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CGGCCG' },
  { name: 'Eco52I', site: 'CGGCCG', cutDiagram: 'C^GGCCG', stickyEnd: "5' GGCC", overhangType: '5prime', clamp: 'GCG' },
  { name: 'EcoO65I', site: 'GGTNACC', cutDiagram: 'G^GTNACC', stickyEnd: "5' GTNAC (5 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GGTAACC' },
  { name: 'EcoO109I', site: 'RGGNCCY', cutDiagram: 'RG^GNCCY', stickyEnd: "5' GNC (3 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'AGGACCC' },
  { name: 'EcoRI', site: 'GAATTC', cutDiagram: 'G^AATTC', stickyEnd: "5' AATT", overhangType: '5prime', clamp: 'CG' },
  { name: 'EcoRV', site: 'GATATC', cutDiagram: 'GAT^ATC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'EcoT14I', site: 'CCWWGG', cutDiagram: 'C^CWWGG', stickyEnd: "5' CWWG", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CCATGG' },
  { name: 'EcoT22I', site: 'ATGCAT', cutDiagram: 'ATGCA^T', stickyEnd: "3' TGCA", overhangType: '3prime', clamp: 'GCG' },
  { name: 'FbaI', site: 'TGATCA', cutDiagram: 'T^GATCA', stickyEnd: "5' GATC", overhangType: '5prime', clamp: 'GCG' },
  { name: 'FokI', site: 'GGATG', cutDiagram: 'GGATG (9/13)', stickyEnd: "5' NNNN (4 nt)", overhangType: '5prime', clamp: 'GCG' },
  { name: 'FseI', site: 'GGCCGGCC', cutDiagram: 'GGCCGG^CC', stickyEnd: "3' CCGG", overhangType: '3prime', clamp: 'GCG' },
  { name: 'HaeII', site: 'RGCGCY', cutDiagram: 'RGCGC^Y', stickyEnd: "3' GCGC", overhangType: '3prime', clamp: 'GCG', concreteSite: 'AGCGCT' },
  { name: 'HaeIII', site: 'GGCC', cutDiagram: 'GG^CC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'HapII', site: 'CCGG', cutDiagram: 'C^CGG', stickyEnd: "5' CG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'HhaI', site: 'GCGC', cutDiagram: 'GCG^C', stickyEnd: "3' CG", overhangType: '3prime', clamp: 'GCG' },
  { name: 'Hin1I', site: 'GRCGYC', cutDiagram: 'GR^CGYC', stickyEnd: "5' CG", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GACGCC' },
  { name: 'HincII', site: 'GTYRAC', cutDiagram: 'GTY^RAC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG', concreteSite: 'GTCAAC' },
  { name: 'HindIII', site: 'AAGCTT', cutDiagram: 'A^AGCTT', stickyEnd: "5' AGCT", overhangType: '5prime', clamp: 'CCC' },
  { name: 'HinfI', site: 'GANTC', cutDiagram: 'G^ANTC', stickyEnd: "5' ANT (3 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GAATC' },
  { name: 'HpaI', site: 'GTTAAC', cutDiagram: 'GTT^AAC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'KpnI', site: 'GGTACC', cutDiagram: 'GGTAC^C', stickyEnd: "3' GTAC", overhangType: '3prime', clamp: 'CGG' },
  { name: 'MboI', site: 'GATC', cutDiagram: '^GATC', stickyEnd: "5' GATC", overhangType: '5prime', clamp: 'GCG' },
  { name: 'MboII', site: 'GAAGA', cutDiagram: 'GAAGA (8/7)', stickyEnd: "3' N (1 nt)", overhangType: '3prime', clamp: 'GCG' },
  { name: 'MluI', site: 'ACGCGT', cutDiagram: 'A^CGCGT', stickyEnd: "5' CGCG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'MspI', site: 'CCGG', cutDiagram: 'C^CGG', stickyEnd: "5' CG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'MunI', site: 'CAATTG', cutDiagram: 'C^AATTG', stickyEnd: "5' AATT", overhangType: '5prime', clamp: 'GCG' },
  { name: 'MvaI', site: 'CCWGG', cutDiagram: 'CC^WGG', stickyEnd: "5' W (1 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CCAGG' },
  { name: 'NaeI', site: 'GCCGGC', cutDiagram: 'GCC^GGC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'NarI', site: 'GGCGCC', cutDiagram: 'GG^CGCC', stickyEnd: "5' CG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'NciI', site: 'CCSGG', cutDiagram: 'CC^SGG', stickyEnd: "5' S (1 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'CCCGG' },
  { name: 'NcoI', site: 'CCATGG', cutDiagram: 'C^CATGG', stickyEnd: "5' CATG", overhangType: '5prime', clamp: 'CATG' },
  { name: 'NdeI', site: 'CATATG', cutDiagram: 'CA^TATG', stickyEnd: "5' TA", overhangType: '5prime', clamp: 'GGAATT' },
  { name: 'NgoMIV', site: 'GCCGGC', cutDiagram: 'G^CCGGC', stickyEnd: "5' CCGG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'NheI', site: 'GCTAGC', cutDiagram: 'G^CTAGC', stickyEnd: "5' CTAG", overhangType: '5prime', clamp: 'CTA' },
  { name: 'NotI', site: 'GCGGCCGC', cutDiagram: 'GC^GGCCGC', stickyEnd: "5' GGCC", overhangType: '5prime', clamp: 'ATAAGAAT' },
  { name: 'NruI', site: 'TCGCGA', cutDiagram: 'TCG^CGA', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'NsbI', site: 'TGCGCA', cutDiagram: 'TGC^GCA', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'NsiI', site: 'ATGCAT', cutDiagram: 'ATGCA^T', stickyEnd: "3' TGCA", overhangType: '3prime', clamp: 'CCA' },
  { name: 'PmaCI', site: 'CACGTG', cutDiagram: 'CAC^GTG', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'PshAI', site: 'GACNNNNGTC', cutDiagram: 'GACNN^NNGTC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG', concreteSite: 'GACATTTGTC' },
  { name: 'PshBI', site: 'ATTAAT', cutDiagram: 'AT^TAAT', stickyEnd: "5' TA", overhangType: '5prime', clamp: 'GCG' },
  { name: 'PstI', site: 'CTGCAG', cutDiagram: 'CTGCA^G', stickyEnd: "3' TGCA", overhangType: '3prime', clamp: 'AAA' },
  { name: 'PvuI', site: 'CGATCG', cutDiagram: 'CGAT^CG', stickyEnd: "3' AT", overhangType: '3prime', clamp: 'GCG' },
  { name: 'PvuII', site: 'CAGCTG', cutDiagram: 'CAG^CTG', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'RsaI', site: 'GTAC', cutDiagram: 'GT^AC', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'SacI', site: 'GAGCTC', cutDiagram: 'GAGCT^C', stickyEnd: "3' AGCT", overhangType: '3prime', clamp: 'CGA' },
  { name: 'SacII', site: 'CCGCGG', cutDiagram: 'CCGC^GG', stickyEnd: "3' GC", overhangType: '3prime', clamp: 'TCC' },
  { name: 'SalI', site: 'GTCGAC', cutDiagram: 'G^TCGAC', stickyEnd: "5' TCGA", overhangType: '5prime', clamp: 'ACG' },
  { name: 'Sau3AI', site: 'GATC', cutDiagram: '^GATC', stickyEnd: "5' GATC", overhangType: '5prime', clamp: 'GCG' },
  { name: 'ScaI', site: 'AGTACT', cutDiagram: 'AGT^ACT', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'SfiI', site: 'GGCCNNNNNGGCC', cutDiagram: 'GGCCNNNN^NGGCC', stickyEnd: "3' NNN (3 nt)", overhangType: '3prime', clamp: 'GCG', concreteSite: 'GGCCTTAATGGCC' },
  { name: 'SmaI', site: 'CCCGGG', cutDiagram: 'CCC^GGG', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'TCC' },
  { name: 'SmiI', site: 'ATTTAAAT', cutDiagram: 'ATTT^AAAT', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'SnaBI', site: 'TACGTA', cutDiagram: 'TAC^GTA', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'SpeI', site: 'ACTAGT', cutDiagram: 'A^CTAGT', stickyEnd: "5' CTAG", overhangType: '5prime', clamp: 'GGA' },
  { name: 'SphI', site: 'GCATGC', cutDiagram: 'GCATG^C', stickyEnd: "3' CATG", overhangType: '3prime', clamp: 'ACA' },
  { name: 'Sse8387I', site: 'CCTGCAGG', cutDiagram: 'CCTGCA^GG', stickyEnd: "3' TGCA", overhangType: '3prime', clamp: 'GCG' },
  { name: 'SspI', site: 'AATATT', cutDiagram: 'AAT^ATT', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'StuI', site: 'AGGCCT', cutDiagram: 'AGG^CCT', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'SwaI', site: 'ATTTAAAT', cutDiagram: 'ATTT^AAAT', stickyEnd: 'Blunt', overhangType: 'blunt', clamp: 'GCG' },
  { name: 'TaqI', site: 'TCGA', cutDiagram: 'T^CGA', stickyEnd: "5' CG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'Tth111I', site: 'GACNNNGTC', cutDiagram: 'GACN^NNGTC', stickyEnd: "5' N (1 nt)", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GACATTGTC' },
  { name: 'VpaK11BI', site: 'GGWCC', cutDiagram: 'G^GWCC', stickyEnd: "5' GWC", overhangType: '5prime', clamp: 'GCG', concreteSite: 'GGACC' },
  { name: 'XbaI', site: 'TCTAGA', cutDiagram: 'T^CTAGA', stickyEnd: "5' CTAG", overhangType: '5prime', clamp: 'GCG' },
  { name: 'XhoI', site: 'CTCGAG', cutDiagram: 'C^TCGAG', stickyEnd: "5' TCGA", overhangType: '5prime', clamp: 'CCG' },
  { name: 'XhoII', site: 'RGATCY', cutDiagram: 'R^GATCY', stickyEnd: "5' GATC", overhangType: '5prime', clamp: 'GCG', concreteSite: 'AGATCT' },
  { name: 'XspI', site: 'CTAG', cutDiagram: 'C^TAG', stickyEnd: "5' TA", overhangType: '5prime', clamp: 'GCG' },
];

export const RESTRICTION_ENZYMES: RestrictionEnzyme[] = RAW_ENZYMES.map((e) => {
  const concreteSite = e.concreteSite ?? e.site;
  return {
    name: e.name,
    site: e.site,
    concreteSite,
    cutDiagram: e.cutDiagram,
    stickyEnd: e.stickyEnd,
    overhangType: e.overhangType,
    clamp: e.clamp,
    overhang: e.clamp + concreteSite,
    tempC: e.tempC ?? 37,
    buffer: e.buffer ?? '',
  };
});

export function complementSiteChar(ch: string): string {
  switch (ch) {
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
    case 'N': return 'N';
    default: return ch;
  }
}

/**
 * Generates crisp two-strand duplex cut-site text showing top/bottom cleavage markers.
 * Example for EcoRI (G^AATTC):
 *   5'  G ▼ A A T T C  3'
 *   3'  C T T A A ▲ G  5'
 */
export function formatDuplexCutSite(enzyme: RestrictionEnzyme): { top: string; bottom: string } {
  if (enzyme.cutDiagram.includes('(')) {
    const comp = enzyme.site.split('').map(complementSiteChar).join('');
    return {
      top: `5' ${enzyme.site} ${enzyme.cutDiagram.split(' ').pop()} 3'`,
      bottom: `3' ${comp} 5'`,
    };
  }
  const topCutIdx = enzyme.cutDiagram.indexOf('^');
  if (topCutIdx === -1) {
    const comp = enzyme.site.split('').map(complementSiteChar).join('');
    return { top: `5' ${enzyme.site} 3'`, bottom: `3' ${comp} 5'` };
  }
  const len = enzyme.site.length;
  const botCutIdx = len - topCutIdx;
  const comp = enzyme.site.split('').map(complementSiteChar).join('');

  const topStr =
    enzyme.site.slice(0, topCutIdx).split('').join(' ') +
    (topCutIdx > 0 ? ' ' : '') +
    '▼' +
    (topCutIdx < len ? ' ' : '') +
    enzyme.site.slice(topCutIdx).split('').join(' ');

  const botStr =
    comp.slice(0, botCutIdx).split('').join(' ') +
    (botCutIdx > 0 ? ' ' : '') +
    '▲' +
    (botCutIdx < len ? ' ' : '') +
    comp.slice(botCutIdx).split('').join(' ');

  return { top: `5' ${topStr} 3'`, bottom: `3' ${botStr} 5'` };
}
