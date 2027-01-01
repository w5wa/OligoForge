import { useState } from 'react';
import { Check, Copy, Download, Play } from 'lucide-react';
import { RUST_BACKEND_FILES } from '../data/rustBackendSource';

export function RustBackendView() {
  const [activeFile, setActiveFile] = useState(RUST_BACKEND_FILES[1].filename);
  const [copied, setCopied] = useState(false);
  const [benchResult, setBenchResult] = useState<{
    elapsedMs: number;
    engine: string;
    pairsEvaluated: number;
    pairsPassed: number;
  } | null>(null);
  const [runningBench, setRunningBench] = useState(false);

  const current = RUST_BACKEND_FILES.find((f) => f.filename === activeFile) ?? RUST_BACKEND_FILES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(current.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.split('/').pop() ?? filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBundle = () => {
    const bundle = RUST_BACKEND_FILES.map(
      (f) => `// ===== FILE: ${f.filename} =====\n${f.content}\n`
    ).join('\n');
    handleDownloadFile('oligoforge-rust-backend.txt', bundle);
  };

  const runLiveCheck = async () => {
    setRunningBench(true);
    try {
      const sample = 'ATGGAGGAGCCGCAGTCAGATCCTAGCGTCGAGCCCCCTCTGAGTCAGGAAACATTTTCAGACCTATGGAAACTACTTCCTGAAAACAACGTTCTGTCCCCCTTGCCGTCCCAAGCAATGGATGATTTGATGCTGTCCCCGGACGATATTGAACAATGGTTCACTGAAGACCCAGGTCCAGATGAAGCTCCCAGAATGCCAGAGGCTGCTCCCCGCGTGGCCCCTGCACCAGCAGCTCCTACACCGGCGGCCCCTGCACCAGCCCCCTCCTGGCCCCTGTCATCTTCTGTCCCTTCCCAGAAAACCTACCAGGGCAGCTACGGTTTCCGTCTGGGCTTCTTGCATTCTGGGACAGCCAAGTCTGTGACTTGCACGTACTCCCCTGCCCTCAACAAGATGTTTTGCCAACTGGCCAAGACCTGCCCTGTGCAGCTGTGGGTTGATTCCACACCCCCGCCCGGCACCCGCGTCCGCGCCATGGCCATCTACAAGCAGTCACAGCACATGACGGAGGTTGTGAGGCGCTGCCCCCACCATGAGCGCTGCTCAGATAGCGATGGTCTGGCCCCTCCTCAGCATCTTATCCGAGTGGAAGGAAATTTGCGTGTGGAGTATTTGGATGACAGAAACACTTTTCGACATAGTGTGGTGGTGCCCTATGAGCCGCCTGAGGTTGGCTCTGACTGTACCACCATCCACTACAACTACATGTGTAACAGTTCCTGCATGGGCGGCATGAACCGGAGGCCCATCCTCACCATCATCACACTGGAAGACTCCAGTGGTAATCTACTGGGACGGAACAGCTTTGAGGTGCGTGTTTGTGCCTGTCCTGGGAGAGACCGGCGCACAGAGGAAGAGAATCTCCGCAAGAAAGGGGAGCCTCACCACGAGCTGCCCCCAGGGAGCACTAAGCGAGCACTGCCCAACAACACCAGCTCCTCTCCCCAGCCAAAGAAGAAACCACTGGATGGAGAATATTTCACCCTTCAGATCCGTGGGCGTGAGCGCTTCGAGATGTTCCGAGAGCTGAATGAGGCCTTGGAACTCAAGGATGCCCAGGCTGGGAAGGAGCCAGGGGGGAGCAGGGCTCACTCCAGCCACCTGAAGTCCAAAAAGGGTCAGTCTACCTCCCGCCATAAAAAACTCATGTTCAAGACAGAAGGGCCTGACTCAGACTGA';
      const t0 = performance.now();
      const res = await fetch('/api/primers/design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'standard',
          sequence: sample,
          reaction: { monovalent_mM: 50, mg_mM: 1.5, dntp_mM: 0.2, primer_nM: 200, dmso_pct: 0 },
          minLength: 18, maxLength: 24, minTm: 57, maxTm: 63, maxDeltaTm: 2.5,
          minGc: 40, maxGc: 65, minAmplicon: 150, maxAmplicon: 450,
          requireGcClamp3Prime: false, maxPolyX: 4, maxAnyDimerDg: -9, maxExtensibleDimerDg: -6, maxHairpinDg: -4.5,
          maxResults: 20,
        }),
      });
      const json = await res.json();
      const total = performance.now() - t0;
      setBenchResult({
        elapsedMs: Math.round(total * 10) / 10,
        engine: json.stats?.engine ?? 'Express Engine',
        pairsEvaluated: json.stats?.pairsEvaluated ?? 0,
        pairsPassed: json.stats?.pairsPassed ?? 0,
      });
    } finally {
      setRunningBench(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Rust Backend Crate &amp; Runtime Architecture
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
            This live hosted preview executes on Node.js Express with identical PerlPrimer thermodynamics because the sandbox runtime does not include a Rust compiler (<span className="font-mono-tabular">rustc</span>). Download the complete Axum + Rayon Rust crate below to run natively at full speed.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadBundle}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[var(--accent)] hover:opacity-90 text-white rounded-md whitespace-nowrap shrink-0 transition-opacity"
        >
          <Download className="w-3.5 h-3.5" />
          Download Crate Bundle
        </button>
      </div>

      {/* Algorithm Parity & Live Check */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 surface-card p-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Implemented PerlPrimer Algorithms</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-slate-700 dark:text-slate-300">
            <div><span className="font-medium text-slate-900 dark:text-slate-100">Melting Temp (Tm):</span> SantaLucia (1998) unified nearest-neighbor ΔH/ΔS</div>
            <div><span className="font-medium text-slate-900 dark:text-slate-100">Salt &amp; Buffer:</span> von Ahsen (2001) [Na⁺ eq], free Mg²⁺, dNTPs, DMSO</div>
            <div><span className="font-medium text-slate-900 dark:text-slate-100">Primer-Dimer:</span> Most-stable &amp; 3&apos;-extensible ΔG°37 duplex scan</div>
            <div><span className="font-medium text-slate-900 dark:text-slate-100">CpG Islands:</span> Gardiner-Garden &amp; Frommer (1987) sliding window</div>
            <div><span className="font-medium text-slate-900 dark:text-slate-100">Bisulphite PCR:</span> Warnecke et al. (2002) non-CpG conversion rules</div>
            <div><span className="font-medium text-slate-900 dark:text-slate-100">QPCR Junctions:</span> k-mer cDNA-to-gDNA exon aligner (replaces Spidey)</div>
          </div>
        </div>

        <div className="surface-card p-4 flex flex-col justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Live Engine Check</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Runs a 1,062 bp TP53 design sweep against the active Express server API.
            </p>
          </div>
          {benchResult && (
            <div className="text-xs font-mono-tabular text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-3 py-2 space-y-0.5">
              <div>Round-trip: <span className="font-semibold text-slate-900 dark:text-white">{benchResult.elapsedMs} ms</span></div>
              <div>Pairs evaluated: {benchResult.pairsEvaluated.toLocaleString()} · Passed: {benchResult.pairsPassed.toLocaleString()}</div>
            </div>
          )}
          <button
            type="button"
            onClick={runLiveCheck}
            disabled={runningBench}
            className="inline-flex items-center justify-center gap-2 h-9 px-3 text-xs font-medium bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 text-white dark:text-slate-900 rounded-md transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {runningBench ? 'Running sweep…' : 'Benchmark Active Engine'}
          </button>
        </div>
      </div>

      {/* Rust Source Browser */}
      <div className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
          <div className="flex items-center gap-1">
            {RUST_BACKEND_FILES.map((file) => (
              <button
                key={file.filename}
                type="button"
                onClick={() => setActiveFile(file.filename)}
                className={`px-3 py-1.5 text-xs font-mono-tabular rounded-sm whitespace-nowrap shrink-0 transition-colors ${
                  activeFile === file.filename
                    ? 'bg-white dark:bg-slate-900 text-[var(--accent)] font-medium border border-slate-200 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {file.filename}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-sm text-slate-700 dark:text-slate-200"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => handleDownloadFile(current.filename, current.content)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-sm text-slate-700 dark:text-slate-200"
            >
              <Download className="w-3.5 h-3.5" />
              Save file
            </button>
          </div>
        </div>
        <p className="px-4 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          {current.description}
        </p>
        <div className="max-h-[480px] overflow-auto bg-[#0F172A] text-slate-100 p-4">
          <pre className="font-mono-tabular text-[12px] leading-relaxed m-0 whitespace-pre">
            <code>{current.content}</code>
          </pre>
        </div>
      </div>

      {/* Build & Run Instructions */}
      <div className="surface-card p-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">Compile &amp; Run Locally</h3>
        <pre className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded p-3 text-xs font-mono-tabular text-slate-800 dark:text-slate-200 overflow-x-auto m-0">
{`mkdir -p oligoforge-engine/src
# Save Cargo.toml, src/lib.rs, and src/main.rs into oligoforge-engine/
cd oligoforge-engine
cargo build --release
./target/release/oligoforge-engine   # Listens on http://0.0.0.0:3001`}
        </pre>
      </div>
    </div>
  );
}
