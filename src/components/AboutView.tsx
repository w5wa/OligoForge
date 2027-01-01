import { Disc, FlaskConical, Mail, ShieldCheck, Sparkles, User } from 'lucide-react';
import type { ColorPalette } from '../utils/themePalettes';

interface AboutViewProps {
  palette: ColorPalette;
  onOpenPlasmids: () => void;
}

const ENGINE_METHODS: { method: string; basis: string; details: string }[] = [
  {
    method: 'Nearest-Neighbor Tm & ΔG°₃₇',
    basis: 'SantaLucia (1998)',
    details: 'Unified ΔH, ΔS, and ΔG°₃₇ dinucleotide stacking with terminal initiation and self-complementarity symmetry.',
  },
  {
    method: 'Salt, Mg²⁺, dNTP & DMSO Correction',
    basis: 'von Ahsen et al. (2001)',
    details: 'Computes free Mg²⁺ = max(0, [Mg²⁺] − [dNTP]), Na⁺ eq = [Na⁺] + 120√[Mg²⁺], and −0.75 °C/% DMSO depression.',
  },
  {
    method: 'Primer3-Style Screening Bounds',
    basis: 'Length · Tm · GC · Poly-X · 3′ Clamp',
    details: 'Filters candidates by length, Tm, ΔTm, GC%, homopolymer runs, 3′ GC clamp, 3′ pentamer stability, and target region.',
  },
  {
    method: 'Dimers & 3′-End Self-Complementarity',
    basis: 'Any & 3′-Extensible ΔG°₃₇',
    details: 'Evaluates self-dimers, cross-dimers, 3′-anchored self-complementarity, and polymerase-extensible duplexes.',
  },
  {
    method: 'Hairpin Stem-Loops',
    basis: 'SantaLucia & Hicks (2004)',
    details: 'Scans stem ≥ 3 bp with loop initiation penalties (3–12 nt) and terminal A–T closing adjustments.',
  },
  {
    method: 'Optimal Annealing Ta & Amplicon Tm',
    basis: 'Rychlik et al. (1990)',
    details: 'Estimates product melt Tm with salt/DMSO correction and suggests optimal PCR annealing temperature.',
  },
  {
    method: 'CpG Islands, ORFs & Splicing',
    basis: 'GGF (1987) · Takai & Jones (2002)',
    details: 'Sliding-window Obs/Exp CpG ratios, methylation notes, 3-frame ORF detection, and cDNA–genomic junction mapping.',
  },
];

export function AboutView({ palette, onOpenPlasmids }: AboutViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <section className="surface-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: palette.accent }}>
            <FlaskConical className="w-4 h-4" />
            About OligoForge
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            PCR Primer Design, Plasmid Mapping &amp; Molecular Cloning Workbench
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            OligoForge combines PerlPrimer-style thermodynamics, Primer3-compatible screening constraints, and
            SnapGene-inspired visualization in one fast workbench that runs both online and 100% offline on web,
            Apple Silicon MacBook, and Ubuntu ARM64.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPlasmids}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white rounded-lg shadow-sm hover:opacity-90 whitespace-nowrap shrink-0 self-start sm:self-center"
          style={{ backgroundColor: palette.accent }}
        >
          <Disc className="w-4 h-4" />
          Browse Addgene Plasmids
        </button>
      </section>

      {/* Attribution / Credits */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Sparkles className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            Created by
          </div>
          <div className="text-base font-semibold text-slate-900 dark:text-white">
            Aistudio.google.com
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Built with React, TypeScript, Vite, Tailwind CSS &amp; Express.
          </p>
        </div>

        <div className="surface-card p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <User className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            Planning by
          </div>
          <div className="text-base font-semibold text-slate-900 dark:text-white">
            Wael Hadi
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Product vision, scientific workflows &amp; feature planning.
          </p>
        </div>

        <div className="surface-card p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Mail className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            Contact
          </div>
          <a
            href="mailto:waelye@gmail.com"
            className="text-base font-semibold hover:underline break-all block"
            style={{ color: palette.accent }}
          >
            waelye@gmail.com
          </a>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Feedback, cloning ideas &amp; collaboration inquiries.
          </p>
        </div>
      </section>

      {/* Primer3-Compatible Engine Table */}
      <section className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Primer3-Compatible Thermodynamics &amp; Screening Engine
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Implemented natively in TypeScript (with an exportable Rust crate in the Rust Engine tab) — no external primer3_core binary required.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            Verified Offline &amp; Server Parity
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="px-6 py-2.5 text-left font-semibold">Feature</th>
                <th className="px-4 py-2.5 text-left font-semibold">Reference / Rule</th>
                <th className="px-6 py-2.5 text-left font-semibold">Implementation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ENGINE_METHODS.map((row) => (
                <tr key={row.method} className="text-slate-700 dark:text-slate-200 align-top">
                  <td className="px-6 py-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {row.method}
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {row.basis}
                  </td>
                  <td className="px-6 py-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                    {row.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Capabilities Snapshot */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card p-5 space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Cloning &amp; Addgene Plasmids</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            10 bundled starter plasmids, public Addgene HTML lookup with full sequence &amp; feature caching (no API key needed), local `.gb`/`.fasta` import, and 100+ restriction enzymes.
          </p>
        </div>

        <div className="surface-card p-5 space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Maps, Gel &amp; Oligo Orders</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Toggleable Linear/Circular plasmid map, virtual agarose gel simulator, circular-aware digest &amp; ligation preview, universal Addgene sequencing primers, and IDT/Sigma order exports.
          </p>
        </div>

        <div className="surface-card p-5 space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Offline Standalone Support</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Installable PWA plus native ARM64 Tauri v2 build scripts for Apple Silicon MacBooks (`.app`/`.dmg`) and Ubuntu ARM64 (`.deb`/`.AppImage`). All saved data stays local on your device.
          </p>
        </div>
      </section>
    </div>
  );
}
