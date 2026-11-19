// Lab 7: statistical independence. From raw bivariate records (x, f) to the contingency table,
// marginal / conditional frequencies, expected frequencies under independence, Pearson's χ² test and p-value.
(function (root) {
  const sum = (a) => a.reduce((s, v) => s + v, 0);

  // ---- 0. Seeded random numbers (Mulberry32), so every simulation can be reproduced -------------
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Draw an index from a discrete distribution p (sums to 1).
  function draw(p, u) {
    let acc = 0;
    for (let k = 0; k < p.length; k++) { acc += p[k]; if (u < acc) return k; }
    return p.length - 1;
  }

  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---- 1. The contingency table, built by counting the records -----------------------------------
  // Distinct values of a column: numeric order if every value is a number, otherwise alphabetical.
  function levelsOf(values) {
    const u = [...new Set(values)];
    const numeric = u.every((v) => v !== "" && isFinite(Number(v)));
    return numeric ? u.sort((a, b) => Number(a) - Number(b)) : u.sort((a, b) => String(a).localeCompare(String(b)));
  }

  // records: array of [x, f, ...]. Returns the levels of X (rows), of F (columns) and the counts n_ij.
  // Levels that never occur are dropped (they would give a zero expected frequency).
  function crosstab(records, { xLevels, fLevels } = {}) {
    let xs = xLevels || levelsOf(records.map((r) => r[0]));
    let fs = fLevels || levelsOf(records.map((r) => r[1]));
    const xi = new Map(xs.map((v, i) => [v, i])), fi = new Map(fs.map((v, j) => [v, j]));
    let O = xs.map(() => new Array(fs.length).fill(0));
    let skipped = 0;
    for (const rec of records) {
      const i = xi.get(rec[0]), j = fi.get(rec[1]);
      if (i === undefined || j === undefined) { skipped++; continue; }
      O[i][j]++;
    }
    const keepR = O.map((row) => sum(row) > 0);
    const keepC = fs.map((_, j) => O.some((row) => row[j] > 0));
    xs = xs.filter((_, i) => keepR[i]);
    fs = fs.filter((_, j) => keepC[j]);
    O = O.filter((_, i) => keepR[i]).map((row) => row.filter((_, j) => keepC[j]));
    return { xs, fs, O, skipped };
  }

  // ---- 2. Special functions for the χ² distribution -----------------------------------------------
  // log Γ(x), Lanczos approximation (g = 7, 9 terms): ~15 significant digits for x > 0.
  const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lnGamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
    x -= 1;
    let a = LANCZOS[0];
    const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }

  // Regularized incomplete gamma functions P(a, x) and Q(a, x) = 1 − P(a, x).
  // Series for x < a + 1, Lentz continued fraction otherwise (Numerical Recipes §6.2).
  function gammaSeries(a, x) {
    let ap = a, del = 1 / a, s = del;
    for (let n = 0; n < 1000; n++) { ap += 1; del *= x / ap; s += del; if (Math.abs(del) < Math.abs(s) * 1e-16) break; }
    return s * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  }
  function gammaCF(a, x) {
    const TINY = 1e-300;
    let b = x + 1 - a, c = 1 / TINY, d = 1 / b, h = d;
    for (let i = 1; i < 1000; i++) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b; if (Math.abs(d) < TINY) d = TINY;
      c = b + an / c; if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-16) break;
    }
    return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
  }
  function gammaP(a, x) { if (x <= 0) return 0; return x < a + 1 ? gammaSeries(a, x) : 1 - gammaCF(a, x); }
  function gammaQ(a, x) { if (x <= 0) return 1; return x < a + 1 ? 1 - gammaSeries(a, x) : gammaCF(a, x); }

  // χ² with k degrees of freedom: P(χ²_k ≤ x) = P(k/2, x/2).
  const chi2CDF = (x, k) => gammaP(k / 2, x / 2);
  const chi2SF = (x, k) => gammaQ(k / 2, x / 2); // the p-value
  function chi2PDF(x, k) {
    if (x < 0) return 0;
    if (x === 0) return k === 2 ? 0.5 : k < 2 ? Infinity : 0;
    return Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lnGamma(k / 2));
  }
  // Critical value: the x with P(χ²_k > x) = alpha (bisection; SF is decreasing).
  function chi2Quantile(alpha, k) {
    let lo = 0, hi = Math.max(10, k);
    while (chi2SF(hi, k) > alpha) hi *= 2;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; chi2SF(mid, k) > alpha ? (lo = mid) : (hi = mid); }
    return (lo + hi) / 2;
  }

  // ---- 3. Frequencies, expected counts and the tests ---------------------------------------------
  function analyse({ xs, fs, O }) {
    const r = xs.length, c = fs.length;
    const rowTot = O.map(sum);
    const colTot = fs.map((_, j) => sum(O.map((row) => row[j])));
    const n = sum(rowTot);

    const joint = O.map((row) => row.map((v) => v / n));                        // f_ij = n_ij / n
    const pX = rowTot.map((v) => v / n), pF = colTot.map((v) => v / n);          // marginals f_i·, f_·j
    const condFgivenX = O.map((row, i) => row.map((v) => v / rowTot[i]));       // f(F = j | X = i) = n_ij / n_i·
    const condXgivenF = O.map((row) => row.map((v, j) => v / colTot[j]));       // f(X = i | F = j) = n_ij / n_·j

    const E = rowTot.map((ri) => colTot.map((cj) => (ri * cj) / n));           // n̂_ij = n_i· n_·j / n
    const contrib = O.map((row, i) => row.map((o, j) => (o - E[i][j]) ** 2 / E[i][j]));
    const resid = O.map((row, i) => row.map((o, j) => (o - E[i][j]) / Math.sqrt(E[i][j])));
    const adjResid = O.map((row, i) => row.map((o, j) =>                          // ≈ N(0, 1) under H0
      (o - E[i][j]) / Math.sqrt(E[i][j] * (1 - rowTot[i] / n) * (1 - colTot[j] / n))));

    const chi2 = sum(contrib.map(sum));
    const df = (r - 1) * (c - 1);
    const p = df > 0 ? chi2SF(chi2, df) : NaN;

    // Likelihood-ratio (G) statistic, same asymptotic χ²_df distribution.
    let G = 0;
    O.forEach((row, i) => row.forEach((o, j) => { if (o > 0) G += 2 * o * Math.log(o / E[i][j]); }));

    // Yates' continuity correction, only meaningful for 2 × 2 tables.
    let yates = null;
    if (r === 2 && c === 2) {
      const y = sum(O.map((row, i) => sum(row.map((o, j) => Math.max(0, Math.abs(o - E[i][j]) - 0.5) ** 2 / E[i][j]))));
      yates = { chi2: y, p: chi2SF(y, 1) };
    }

    const k = Math.min(r, c) - 1;
    const V = k > 0 ? Math.sqrt(chi2 / (n * k)) : NaN;       // Cramér's V ∈ [0, 1]
    const C = Math.sqrt(chi2 / (chi2 + n));                   // Pearson's contingency coefficient
    const Ecells = E.flat();
    const minE = Math.min(...Ecells);
    const small = Ecells.filter((e) => e < 5).length;

    return { xs, fs, O, r, c, n, rowTot, colTot, joint, pX, pF, condFgivenX, condXgivenF, E, contrib, resid, adjResid,
      chi2, df, p, G, pG: df > 0 ? chi2SF(G, df) : NaN, yates, V, k, C, minE, small, cochranOK: minE >= 1 && small <= 0.2 * Ecells.length };
  }

  // Cohen's conventional thresholds for Cramér's V, which depend on min(r, c) − 1.
  function strength(V, k) {
    const t = [[0.1, 0.3, 0.5], [0.07, 0.21, 0.35], [0.06, 0.17, 0.29], [0.05, 0.15, 0.25]][Math.min(k, 4) - 1];
    if (!t || !isFinite(V)) return "—";
    return V < t[0] ? "negligible" : V < t[1] ? "weak" : V < t[2] ? "moderate" : "strong";
  }

  // ---- 4. Permutation test --------------------------------------------------------------------------
  // Shuffling the F column destroys any link with X but keeps both marginals, hence keeps E.
  // The permuted χ² values are a sample from the exact (conditional) null distribution.
  function permutationTest(records, a, M, seed) {
    const xi = new Map(a.xs.map((v, i) => [v, i])), fi = new Map(a.fs.map((v, j) => [v, j]));
    const X = [], F = [];
    for (const rec of records) {
      const i = xi.get(rec[0]), j = fi.get(rec[1]);
      if (i !== undefined && j !== undefined) { X.push(i); F.push(j); }
    }
    const rand = rng(seed), c = a.c, cells = a.r * c;
    const Einv = new Float64Array(cells), Ef = new Float64Array(cells);
    a.E.forEach((row, i) => row.forEach((e, j) => { Ef[i * c + j] = e; Einv[i * c + j] = 1 / e; }));
    const counts = new Int32Array(cells), stats = new Float64Array(M), Fp = Int32Array.from(F);
    let ge = 0;
    for (let m = 0; m < M; m++) {
      shuffle(Fp, rand);
      counts.fill(0);
      for (let t = 0; t < X.length; t++) counts[X[t] * c + Fp[t]]++;
      let s = 0;
      for (let q = 0; q < cells; q++) { const d = counts[q] - Ef[q]; s += d * d * Einv[q]; }
      stats[m] = s;
      if (s >= a.chi2 - 1e-9) ge++;
    }
    return { stats, p: (ge + 1) / (M + 1), M };
  }

  // ---- 5. Reading a CSV / TSV file -----------------------------------------------------------------
  function splitLine(line, delim) {
    const out = [];
    let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { out.push(cur.trim()); cur = ""; } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }
  function parseCSV(text, header = true) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    if (!lines.length) return { columns: [], rows: [] };
    const first = lines[0];
    const delim = ["\t", ";", ","].map((d) => [d, first.split(d).length]).sort((p, q) => q[1] - p[1])[0][0];
    const rows = lines.map((l) => splitLine(l, delim));
    const width = Math.max(...rows.map((r) => r.length));
    const columns = header ? rows.shift().map((h, i) => h || `column ${i + 1}`) : Array.from({ length: width }, (_, i) => `column ${i + 1}`);
    while (columns.length < width) columns.push(`column ${columns.length + 1}`);
    return { columns, rows: rows.map((r) => columns.map((_, i) => r[i] ?? "")), delim };
  }

  root.Lab7Chi = { rng, draw, shuffle, levelsOf, crosstab, lnGamma, gammaP, gammaQ, chi2CDF, chi2SF, chi2PDF, chi2Quantile,
    analyse, strength, permutationTest, parseCSV };
  if (typeof module !== "undefined") module.exports = root.Lab7Chi;
})(typeof globalThis !== "undefined" ? globalThis : this);
