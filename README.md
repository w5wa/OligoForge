# OligoForge

**OligoForge** is a PCR primer design, plasmid mapping, and molecular cloning workbench inspired by PerlPrimer and SnapGene. It runs as a full-stack web app, an installable offline Progressive Web App (PWA), and a standalone native desktop app for **Apple Silicon macOS (M1/M2/M3/M4)** and **Ubuntu ARM64**.

It is built using the source of [**PerlPrimer**](https://perlprimer.sourceforge.net/download.html/) which is incooperate Primer3 codes in Perl language.

---

## Features

### Primer Design & Thermodynamics
- **4 PCR Design Modes**: Standard / Cloning (with restriction enzyme overhangs and reading-frame adjustment), Real-Time qPCR (intron–exon junction spanning), Bisulphite (methylation-specific conversion), and Sequencing (tiled forward/reverse reads).
- **Thermodynamic Engine**: Nearest-neighbor ΔH/ΔS/ΔG°₃₇ calculations with monovalent/Mg²⁺/dNTP salt correction, DMSO depression, hairpin stem-loop detection, self-dimer and cross-dimer alignment scoring, optimal annealing temperature (Ta), and equilibrium melt/sensitivity plots.
- **CpG Island Breakdown**: Gardiner-Garden & Frommer (1987) sliding-window island detection with observed/expected CpG ratios, Takai & Jones (2002) checks, and methylation-sensitivity notes.
- **Restriction Enzyme Library**: 100+ enzymes with recognition sequences, cut diagrams, 5′/3′/blunt sticky-end metadata, incubation temperatures, and recommended buffers.

### Addgene Plasmids & Molecular Cloning
- **Public HTML Addgene Lookup (No API Key Needed)**: Enter any numeric Addgene ID (e.g., `50005`, `52961`, `42230`, `12260`) to retrieve plasmid metadata plus verified full nucleotide sequences and feature annotations directly from public Addgene HTML pages and their linked sequence viewer assets. Every fetched plasmid is automatically cached locally for offline use.
- **10 Starter Reference Plasmids**:
  - **Core cloning**: `pUC19` (#50005), `pET-28a(+)`, `pcDNA3.1(+)`
  - **CRISPR / Cas9**: `pX330-U6-Chimeric_BB-CBh-hSpCas9` (#42230), `lentiCRISPR v2` (#52961)
  - **Packaging vectors**: `psPAX2` (#12260), `pMD2.G` (#12259), `pAAV-CAG-GFP` (#37825)
  - **Fluorescent reporters**: `pEGFP-N1`, `mCherry2-C1` (#54563)
  - *Note: The 10 bundled starter vectors are representative scaffold maps (exact sizes, feature annotations, and canonical sequencing primer/MCS motifs). Use live Addgene lookup or import a local `.gb`/`.gbk`/`.fasta` file for verified base-by-base sequences.*
- **Local File Import**: Import `.gb`, `.gbk`, `.genbank`, `.fasta`, `.fa`, `.fna`, `.seq`, or `.txt` files (up to 5 MB) completely offline.
- **Linear & Circular Plasmid Map**: Toggle directly inside the **Map** tab to view directional feature arcs, unique 6+ cutter radial sites (click to send to Digest), PCR primer pairs, and universal sequencing primers.
- **Virtual Agarose Gel & In-Silico Digest**: Simulate single or double circular/linear digests with overhang compatibility notes, optional insert ligation preview, 0.8–3.0% agarose gel migration with `1 kb Plus` / `100 bp` / `1 kb` ladders, and UV Darkroom / Print themes.
- **Universal Sequencing Primer Checker**: Scans templates (0–2 mismatches) against canonical Addgene primers (`M13F (-21)`, `M13R`, `T7`, `SP6`, `CMV-F`, `hU6-F (LKO.1)`, `BGH-rev`, `EGFP-C`, `EGFP-N`).
- **Order-Ready Oligo Export**: Copy TSV or download CSV order sheets formatted for **IDT** and **Sigma**, with scale/purification options and formula-safe spreadsheet quoting.
- **Color Themes & Dark Mode**: SnapGene-inspired vibrant accent palettes with full light/dark mode support.

---

## Quick Start (Web / Local Development)

### Prerequisites
- **Node.js** 20+ (22 LTS recommended)
- **npm** 10+

### Run Locally
```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
npm install
npm run dev
```

Open `http://localhost:3000`. No API keys are required for primer design, restriction digests, gel simulation, local GenBank/FASTA import, or Addgene HTML lookup.

### GitHub Pages

The static app is deployed at https://w5wa.github.io/OligoForge/ on pushes to `main`.
Primer design and analysis run in the browser. GitHub Pages does not run the Express
server, so live Addgene lookup requires a server deployment; bundled and cached
plasmids and local file imports remain available.

### Available Scripts
| Script | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port `3000` |
| `npm run build` | Build production web bundle & PWA service worker into `dist/` |
| `npm run start` | Run production server (`node server.ts`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` and compiled server output |

---

## Offline & Standalone Desktop Instructions

OligoForge uses an in-browser compute fallback (`src/utils/engineClient.ts`) plus a Workbox service worker (`vite-plugin-pwa`) so primer design, thermodynamic analysis, dimers/hairpins, CpG islands, restriction digests, virtual gels, GenBank/FASTA imports, and cached plasmids work **100% offline** with no backend server running.

### Option 1: Install as an Offline PWA (Fastest)
1. Open the deployed OligoForge URL (or run `npm run build && npm run preview` locally) once while online.
2. Click **Install App** in the top bar—or use your browser menu:
   - **Chrome / Edge**: Address bar install icon → **Install OligoForge**
   - **Safari (macOS)**: **File → Add to Dock…**
3. Once installed, OligoForge launches in its own window and runs completely offline.

### Option 2: Standalone App for Apple Silicon MacBook (M1/M2/M3/M4)
Builds a native `.app` bundle and `.dmg` installer targeting `aarch64-apple-darwin` via Tauri v2:

**Prerequisites**: macOS on Apple Silicon, Xcode Command Line Tools (`xcode-select --install`), Node.js 20+, and Rust (the script installs `rustup` automatically if missing).

```bash
chmod +x desktop/build-macos-arm64.sh
./desktop/build-macos-arm64.sh
```

**Outputs**:
- `src-tauri/target/aarch64-apple-darwin/release/bundle/macos/OligoForge.app`
- `src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/*.dmg`

Drag **OligoForge.app** to `/Applications`. The script applies an ad-hoc signature for local launch. If macOS Gatekeeper prompts on first open, right-click the app → **Open** → **Open** (or run `xattr -dr com.apple.quarantine /Applications/OligoForge.app`).

### Option 3: Standalone App for Ubuntu ARM64 (22.04 / 24.04)
Works on ARM64 laptops, Apple Silicon Ubuntu VMs (UTM/Parallels/Asahi), Raspberry Pi 4/5, and ARM workstations.

```bash
chmod +x desktop/build-ubuntu-arm64.sh
./desktop/build-ubuntu-arm64.sh
```

The script automatically installs native WebKitGTK/GTK dependencies (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, etc.), installs Rust if needed, builds the offline web bundle, and outputs:
- `.deb` package: `src-tauri/target/release/bundle/deb/`
- `.AppImage`: `src-tauri/target/release/bundle/appimage/`

Install the `.deb` package:
```bash
sudo apt install ./src-tauri/target/release/bundle/deb/*.deb
```
Or run the portable `.AppImage`:
```bash
chmod +x src-tauri/target/release/bundle/appimage/*.AppImage
./src-tauri/target/release/bundle/appimage/*.AppImage
```

### Option 4: Automated GitHub Actions Releases
This repository includes `.github/workflows/desktop-release.yml`, which builds both ARM64 installers in the cloud on:
- Manual trigger (**Actions → Build Standalone Offline Desktop Apps (ARM64) → Run workflow**)
- Pushing a version tag:
  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```
Download `OligoForge-macOS-AppleSilicon-arm64` (`.dmg` / `.app`) and `OligoForge-Ubuntu-ARM64` (`.deb` / `.AppImage`) directly from the workflow run's **Artifacts**.

### What Works Offline vs. Online
| Feature | Offline (PWA / Desktop) | Online (Express Server) |
| --- | :---: | :---: |
| Primer design, Tm, dimers, hairpins, melt curves | Yes | Yes |
| Restriction scanning, digest & ligation preview | Yes | Yes |
| Virtual agarose gel simulator | Yes | Yes |
| CpG island & ORF analysis | Yes | Yes |
| Universal sequencing primer checker | Yes | Yes |
| 10 bundled starter plasmids | Yes | Yes |
| Local `.gb` / `.gbk` / `.fasta` plasmid import | Yes | Yes |
| Previously fetched Addgene plasmids (local cache) | Yes | Yes |
| Saved primers & IDT/Sigma order sheet export | Yes | Yes |
| Fetching a **new** Addgene ID by number | Requires network | Yes (public HTML + `.gbk`) |

> **Offline storage**: Saved primers (`oligoforge.savedPrimers.v1`), color theme preferences (`oligoforge.colorTheme.v1`), and cached Addgene/imported plasmids (`oligoforge.plasmidCache.v1`) are stored locally in browser/webview `localStorage`.

---

## API Routes (Web Server Mode)

| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Health & runtime status |
| `GET /api/enzymes` | Restriction enzyme catalog |
| `POST /api/sequence/analyze` | Sequence GC, ORF, CpG island, and exon/intron analysis |
| `POST /api/primers/design` | Full primer pair design for any of the 4 modes |
| `POST /api/primers/analyze` | Standalone primer pair thermodynamics & melt/sensitivity curves |
| `GET /api/addgene/:id` | Public Addgene HTML lookup (metadata + verified `.gbk` sequence when available; no API key required) |

### Built-In Safeguards
- Addgene lookups accept numeric 1–7 digit IDs only, follow strict HTTPS host allowlisting (`www.addgene.org` and `sequences.addgene.org`), enforce request timeouts and response size limits, and return structured plain-text data rather than raw HTML.
- Uploaded GenBank/FASTA files are capped at 5 MB and parsed strictly as text.
- Exported CSV order sheets neutralize leading spreadsheet formula characters (`=`, `+`, `-`, `@`).

---

## Environment Variables

See `.env.example`. No API keys are needed to run OligoForge's primer design, cloning workbench, or public Addgene HTML lookup.
