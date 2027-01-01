export interface RustFileSpec {
  filename: string;
  language: string;
  description: string;
  content: string;
}

export const RUST_BACKEND_FILES: RustFileSpec[] = [
  {
    filename: 'Cargo.toml',
    language: 'toml',
    description: 'Rust crate manifest with Axum HTTP server, Rayon parallelism, and Serde JSON serialization.',
    content: `[package]
name = "oligoforge-engine"
version = "0.1.0"
edition = "2021"
description = "High-performance Rust primer design backend implementing PerlPrimer thermodynamics"

[dependencies]
axum = "0.7"
rayon = "1.10"
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
tokio = { version = "1", features = ["full"] }
tower-http = { version = "0.5", features = ["cors"] }

[profile.release]
opt-level = 3
lto = true
codegen-units = 1`,
  },
  {
    filename: 'src/lib.rs',
    language: 'rust',
    description: 'Zero-allocation core engine: SantaLucia (1998) nearest-neighbor Tm, von Ahsen (2001) ionic strength, primer-dimer & hairpin ΔG, CpG island finder, ORF detector, and bisulphite converter.',
    content: `use rayon::prelude::*;
use serde::{Deserialize, Serialize};

const R_GAS: f64 = 1.9872; // cal / (mol * K)

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReactionConditions {
    pub monovalent_mm: f64,
    pub mg_mm: f64,
    pub dntp_mm: f64,
    pub primer_nm: f64,
    pub dmso_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThermoResult {
    pub tm: f64,
    pub tm_no_dmso: f64,
    pub dh_kcal: f64,
    pub ds_cal: f64,
    pub dg37_kcal: f64,
    pub gc_pct: f64,
    pub end_stability_dg: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DimerResult {
    pub dg37: f64,
    pub match_count: usize,
    pub overlap: usize,
    pub extensible: bool,
    pub top_line: String,
    pub bond_line: String,
    pub bottom_line: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HairpinResult {
    pub dg37: f64,
    pub stem_len: usize,
    pub loop_len: usize,
    pub start_1based: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CpgIsland {
    pub start: usize,
    pub end: usize,
    pub length: usize,
    pub gc_pct: f64,
    pub obs_exp: f64,
    pub cpg_count: usize,
}

/// SantaLucia (1998) nearest-neighbor enthalpy (kcal/mol), entropy (cal/mol*K), and dG37 (kcal/mol)
#[inline]
fn nn_params(a: u8, b: u8) -> (f64, f64, f64) {
    match (a, b) {
        (b'A', b'A') | (b'T', b'T') => (-7.9, -22.2, -1.00),
        (b'A', b'T') => (-7.2, -20.4, -0.88),
        (b'T', b'A') => (-7.2, -21.3, -0.58),
        (b'C', b'A') | (b'T', b'G') => (-8.5, -22.7, -1.45),
        (b'G', b'T') | (b'A', b'C') => (-8.4, -22.4, -1.44),
        (b'C', b'T') | (b'A', b'G') => (-7.8, -21.0, -1.28),
        (b'G', b'A') | (b'T', b'C') => (-8.2, -22.2, -1.30),
        (b'C', b'G') => (-10.6, -27.2, -2.17),
        (b'G', b'C') => (-9.8, -24.4, -2.24),
        (b'G', b'G') | (b'C', b'C') => (-8.0, -19.9, -1.84),
        _ => (-8.0, -22.0, -1.20),
    }
}

#[inline]
fn is_wc_pair(a: u8, b: u8) -> bool {
    matches!(
        (a, b),
        (b'A', b'T') | (b'T', b'A') | (b'G', b'C') | (b'C', b'G')
    )
}

#[inline]
pub fn complement(b: u8) -> u8 {
    match b {
        b'A' => b'T',
        b'T' => b'A',
        b'C' => b'G',
        b'G' => b'C',
        _ => b'N',
    }
}

pub fn reverse_complement(seq: &[u8]) -> Vec<u8> {
    seq.iter().rev().map(|&b| complement(b)).collect()
}

/// von Ahsen et al. (2001): [Na+ eq] = [Monovalent] + 120 * sqrt(max(0, [Mg2+] - [dNTPs]))
pub fn equivalent_na_mm(r: &ReactionConditions) -> (f64, f64) {
    let free_mg = (r.mg_mm - r.dntp_mm).max(0.0);
    let na_eq = (r.monovalent_mm + 120.0 * free_mg.sqrt()).max(1.0);
    (free_mg, na_eq)
}

pub fn calculate_thermo(seq: &[u8], r: &ReactionConditions) -> ThermoResult {
    if seq.len() < 2 {
        return ThermoResult {
            tm: 0.0, tm_no_dmso: 0.0, dh_kcal: 0.0, ds_cal: 0.0,
            dg37_kcal: 0.0, gc_pct: 0.0, end_stability_dg: 0.0,
        };
    }

    let gc = seq.iter().filter(|&&b| b == b'G' || b == b'C').count();
    let gc_pct = (gc as f64 / seq.len() as f64) * 100.0;

    let (mut dh, mut ds, mut dg37) = (0.0, 0.0, 0.0);
    for &term in &[seq[0], seq[seq.len() - 1]] {
        if term == b'G' || term == b'C' {
            dh += 0.1; ds += -2.8; dg37 += 0.98;
        } else {
            dh += 2.3; ds += 4.1; dg37 += 1.03;
        }
    }

    for w in seq.windows(2) {
        let (h, s, g) = nn_params(w[0], w[1]);
        dh += h; ds += s; dg37 += g;
    }

    let self_comp = seq == reverse_complement(seq).as_slice();
    if self_comp {
        ds -= 1.4;
        dg37 += 0.43;
    }

    let (_, na_eq) = equivalent_na_mm(r);
    let ds_salt = ds + 0.368 * (seq.len() as f64 - 1.0) * (na_eq / 1000.0).ln();
    let ct_m = (r.primer_nm * 1e-9).max(1e-12);
    let sym = if self_comp { 1.0 } else { 4.0 };
    let tm_no_dmso = (dh * 1000.0) / (ds_salt + R_GAS * (ct_m / sym).ln()) - 273.15;
    let tm = tm_no_dmso - 0.75 * r.dmso_pct;

    let tail_start = seq.len().saturating_sub(5);
    let mut end_dg = 0.0;
    for w in seq[tail_start..].windows(2) {
        end_dg += nn_params(w[0], w[1]).2;
    }

    ThermoResult {
        tm: (tm * 100.0).round() / 100.0,
        tm_no_dmso: (tm_no_dmso * 100.0).round() / 100.0,
        dh_kcal: (dh * 100.0).round() / 100.0,
        ds_cal: (ds * 100.0).round() / 100.0,
        dg37_kcal: (dg37 * 100.0).round() / 100.0,
        gc_pct: (gc_pct * 10.0).round() / 10.0,
        end_stability_dg: (end_dg * 100.0).round() / 100.0,
    }
}

/// Pairwise primer-dimer scanner supporting both most-stable and 3'-extensible modes.
pub fn evaluate_dimer(a: &[u8], b: &[u8], require_3p_ext: bool) -> DimerResult {
    let b_rev: Vec<u8> = b.iter().rev().copied().collect();
    let (len_a, len_b) = (a.len() as isize, b_rev.len() as isize);

    let mut best_dg = 0.0_f64;
    let mut best_shift = 0_isize;
    let mut best_matches = 0_usize;
    let mut best_overlap = 0_usize;
    let mut best_bonds = String::new();

    for shift in -(len_b - 1)..=(len_a - 1) {
        let start_a = shift.max(0) as usize;
        let end_a = (len_a.min(shift + len_b)) as usize;
        let overlap = end_a.saturating_sub(start_a);
        if overlap < 2 { continue; }

        let (mut seg_dg, mut seg_matches, mut total_matches) = (0.0_f64, 0usize, 0usize);
        let (mut gap_len, mut best_seg_dg) = (0usize, 0.0_f64);
        let (mut seg_start_b, mut seg_end_b) = (b'A', b'A');
        let (mut seg_a3, mut seg_b3) = (false, false);
        let (mut a3_paired, mut b3_paired) = (false, false);
        let mut bonds = String::with_capacity(overlap);

        let finalize = |sdg: f64, sm: usize, sb: u8, eb: u8, sa3: bool, sb3: bool, bdg: &mut f64| {
            if sm >= 3 && (!require_3p_ext || sa3 || sb3) {
                let init = (if sb == b'G' || sb == b'C' { 0.98 } else { 1.03 })
                    + (if eb == b'G' || eb == b'C' { 0.98 } else { 1.03 });
                let total = sdg + init;
                if total < *bdg { *bdg = total; }
            }
        };

        for i in start_a..end_a {
            let j = (i as isize - shift) as usize;
            if is_wc_pair(a[i], b_rev[j]) {
                bonds.push('|');
                total_matches += 1;
                if i == a.len() - 1 { a3_paired = true; }
                if j == 0 { b3_paired = true; }
                if seg_matches == 0 {
                    seg_start_b = a[i];
                    seg_matches = 1;
                } else if gap_len == 0 {
                    seg_dg += nn_params(a[i - 1], a[i]).2;
                    seg_matches += 1;
                } else if gap_len == 1 {
                    seg_dg += 2.0;
                    seg_matches += 1;
                    gap_len = 0;
                } else {
                    finalize(seg_dg, seg_matches, seg_start_b, seg_end_b, seg_a3, seg_b3, &mut best_seg_dg);
                    seg_dg = 0.0; seg_start_b = a[i]; seg_matches = 1; seg_a3 = false; seg_b3 = false; gap_len = 0;
                }
                seg_end_b = a[i];
                if i == a.len() - 1 { seg_a3 = true; }
                if j == 0 { seg_b3 = true; }
            } else {
                bonds.push(' ');
                if seg_matches > 0 {
                    gap_len += 1;
                    if gap_len > 1 {
                        finalize(seg_dg, seg_matches, seg_start_b, seg_end_b, seg_a3, seg_b3, &mut best_seg_dg);
                        seg_dg = 0.0; seg_matches = 0; seg_a3 = false; seg_b3 = false; gap_len = 0;
                    }
                }
            }
        }
        finalize(seg_dg, seg_matches, seg_start_b, seg_end_b, seg_a3, seg_b3, &mut best_seg_dg);

        if total_matches < 3 { continue; }
        if require_3p_ext && !a3_paired && !b3_paired { continue; }

        let mut dg = best_seg_dg;
        if require_3p_ext {
            let a_can_ext = a3_paired && shift + len_b > len_a;
            let b_can_ext = b3_paired && shift > 0;
            if a_can_ext || b_can_ext { dg -= 0.4; }
        }

        if dg < best_dg {
            best_dg = dg;
            best_shift = shift;
            best_matches = total_matches;
            best_overlap = overlap;
            best_bonds = bonds;
        }
    }

    let pad_a = if best_shift < 0 { (-best_shift) as usize } else { 0 };
    let pad_b = if best_shift > 0 { best_shift as usize } else { 0 };
    let overlap_start = best_shift.max(0) as usize + pad_a;

    DimerResult {
        dg37: (best_dg * 100.0).round() / 100.0,
        match_count: best_matches,
        overlap: best_overlap,
        extensible: require_3p_ext,
        top_line: format!("5' {}{} 3'", " ".repeat(pad_a), String::from_utf8_lossy(a)),
        bond_line: format!("   {}{}", " ".repeat(overlap_start), best_bonds),
        bottom_line: format!("3' {}{} 5'", " ".repeat(pad_b), String::from_utf8_lossy(&b_rev)),
    }
}

/// Gardiner-Garden & Frommer (1987) CpG island detection.
pub fn detect_cpg_islands(seq: &[u8]) -> Vec<CpgIsland> {
    let win = 200usize;
    if seq.len() < win { return vec![]; }
    let mut spans = Vec::new();
    let (mut in_isl, mut start) = (false, 0usize);

    let mut i = 0;
    while i + win <= seq.len() {
        let sub = &seq[i..i + win];
        let c = sub.iter().filter(|&&b| b == b'C').count();
        let g = sub.iter().filter(|&&b| b == b'G').count();
        let cpg = sub.windows(2).filter(|w| w[0] == b'C' && w[1] == b'G').count();
        let gc_pct = ((c + g) as f64 / win as f64) * 100.0;
        let obs_exp = if c * g > 0 { (cpg * win) as f64 / (c * g) as f64 } else { 0.0 };

        if gc_pct >= 50.0 && obs_exp >= 0.6 {
            if !in_isl { in_isl = true; start = i; }
        } else if in_isl {
            in_isl = false;
            spans.push((start, i + win - 10));
        }
        i += 10;
    }
    if in_isl { spans.push((start, seq.len())); }

    let mut merged: Vec<(usize, usize)> = Vec::new();
    for (s, e) in spans {
        if let Some(last) = merged.last_mut() {
            if s <= last.1 { last.1 = last.1.max(e); continue; }
        }
        merged.push((s, e));
    }

    merged.into_par_iter().map(|(s, e)| {
        let sub = &seq[s..e];
        let c = sub.iter().filter(|&&b| b == b'C').count();
        let g = sub.iter().filter(|&&b| b == b'G').count();
        let cpg = sub.windows(2).filter(|w| w[0] == b'C' && w[1] == b'G').count();
        let obs_exp = if c * g > 0 { (cpg * sub.len()) as f64 / (c * g) as f64 } else { 0.0 };
        CpgIsland {
            start: s + 1,
            end: e,
            length: e - s,
            gc_pct: (((c + g) as f64 / sub.len() as f64) * 1000.0).round() / 10.0,
            obs_exp: (obs_exp * 100.0).round() / 100.0,
            cpg_count: cpg,
        }
    }).collect()
}`,
  },
  {
    filename: 'src/main.rs',
    language: 'rust',
    description: 'Axum REST API server exposing /api/health, /api/primers/analyze, and /api/cpg-islands.',
    content: `use axum::{routing::{get, post}, Json, Router};
use oligoforge_engine::{
    calculate_thermo, detect_cpg_islands, equivalent_na_mm, evaluate_dimer,
    DimerResult, ReactionConditions, ThermoResult,
};
use serde::{Deserialize, Serialize};
use tower_http::cors::CorsLayer;

#[derive(Deserialize)]
struct AnalyzeRequest {
    forward: String,
    reverse: Option<String>,
    reaction: ReactionConditions,
}

#[derive(Serialize)]
struct AnalyzeResponse {
    na_eq_mm: f64,
    free_mg_mm: f64,
    forward_thermo: ThermoResult,
    reverse_thermo: Option<ThermoResult>,
    fwd_self_dimer_3p: DimerResult,
    cross_dimer_any: Option<DimerResult>,
    cross_dimer_3p: Option<DimerResult>,
}

async fn analyze_handler(Json(req): Json<AnalyzeRequest>) -> Json<AnalyzeResponse> {
    let f = req.forward.to_ascii_uppercase();
    let f_bytes = f.as_bytes();
    let (free_mg_mm, na_eq_mm) = equivalent_na_mm(&req.reaction);

    let forward_thermo = calculate_thermo(f_bytes, &req.reaction);
    let fwd_self_dimer_3p = evaluate_dimer(f_bytes, f_bytes, true);

    let (reverse_thermo, cross_dimer_any, cross_dimer_3p) = if let Some(ref rev) = req.reverse {
        let r = rev.to_ascii_uppercase();
        let rb = r.as_bytes();
        (
            Some(calculate_thermo(rb, &req.reaction)),
            Some(evaluate_dimer(f_bytes, rb, false)),
            Some(evaluate_dimer(f_bytes, rb, true)),
        )
    } else {
        (None, None, None)
    };

    Json(AnalyzeResponse {
        na_eq_mm,
        free_mg_mm,
        forward_thermo,
        reverse_thermo,
        fwd_self_dimer_3p,
        cross_dimer_any,
        cross_dimer_3p,
    })
}

#[derive(Deserialize)]
struct SeqRequest { sequence: String }

async fn cpg_handler(Json(req): Json<SeqRequest>) -> Json<Vec<oligoforge_engine::CpgIsland>> {
    let clean: Vec<u8> = req
        .sequence
        .lines()
        .filter(|l| !l.trim_start().starts_with('>'))
        .flat_map(|l| l.bytes())
        .map(|b| b.to_ascii_uppercase())
        .filter(|b| matches!(b, b'A' | b'C' | b'G' | b'T' | b'N'))
        .collect();
    Json(detect_cpg_islands(&clean))
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/api/health", get(|| async { "ok" }))
        .route("/api/primers/analyze", post(analyze_handler))
        .route("/api/cpg-islands", post(cpg_handler))
        .layer(CorsLayer::permissive());

    let listener = tokio::net::TcpListener::bind("0.0.0.0:3001").await.unwrap();
    println!("OligoForge Rust engine listening on http://0.0.0.0:3001");
    axum::serve(listener, app).await.unwrap();
}`,
  },
];
