// Lab 10 — the Poisson process: simulation and goodness of fit (no DOM).
// Needs lab7/chisq.js (Lab7Chi: lnGamma, gammaP, gammaQ, chi2SF).
"use strict";
(function (root) {
  const C = root.Lab7Chi;

  // mulberry32 (same seeded PRNG as Labs 7–9).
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

  // ---- 1. Three constructions of one path on [0, T] ------------------------------------------------
  // Each returns the sorted arrival times S_1 < S_2 < … ≤ T.

  // (a) From the axioms: cut [0, T] into slots of width Δ; each slot holds an arrival with probability λΔ,
  //     independently. No exponential is used anywhere: it has to emerge.
  function pathGrid(lambda, T, rand, dt) {
    const p = lambda * dt, m = Math.round(T / dt), out = [];
    for (let i = 1; i <= m; i++) if (rand() < p) out.push(i * dt);
    return out;
  }
  // (b) Exponential gaps by inversion: T_i = −ln(U_i)/λ, S_n = T_1 + … + T_n.
  function pathExp(lambda, T, rand) {
    const out = [];
    let s = 0;
    for (;;) {
      s += -Math.log(1 - rand()) / lambda;
      if (s > T) return out;
      out.push(s);
    }
  }
  // (c) Order statistics: N(T) ~ Poisson(λT), then N(T) uniform points on [0, T], sorted.
  function poissonDraw(mu, rand) {
    // Knuth's product method in chunks of mean ≤ 30, to avoid underflow of e^{−μ}.
    let n = 0;
    while (mu > 0) {
      const m = Math.min(mu, 30), L = Math.exp(-m);
      let k = 0, prod = rand();
      while (prod > L) { k++; prod *= rand(); }
      n += k; mu -= m;
    }
    return n;
  }
  function pathUniform(lambda, T, rand) {
    const n = poissonDraw(lambda * T, rand), out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = T * rand();
    return out.sort((x, y) => x - y);
  }

  function path(method, lambda, T, rand, dt) {
    if (method === "grid") return pathGrid(lambda, T, rand, dt);
    if (method === "uniform") return pathUniform(lambda, T, rand);
    return pathExp(lambda, T, rand);
  }

  // ---- 2. Simulate M independent paths and collect the statistics -----------------------------------
  // S[k]:  the k-th arrival time S_k of each path (k = 1…K)
  // gaps:  the first K interarrival times T_1 … T_K of each path, pooled (i.i.d. Exp(λ) by the theorem)
  // Nt:    N(t) of each path, for the chosen t ≤ T;  NT: N(T)
  // u:     all the arrival times of the paths divided by T, pooled (conditional uniformity)
  // Only paths with at least K arrivals in [0, T] enter S and gaps: keeping all the gaps observed in [0, T]
  // would be biased towards short gaps (a gap is seen only if it ends before T), and keeping the S_k of the
  // paths that reach k only would bias S_k downwards. With λT well above K those paths are negligible.
  function simulate({ lambda, T, M, K, t, method, dt, seed }) {
    const rand = rng(seed);
    const gaps = [], S = Array.from({ length: K + 1 }, () => []), Nt = new Int32Array(M), NT = new Int32Array(M), u = [];
    const examples = [];
    let missingK = 0;
    for (let m = 0; m < M; m++) {
      const s = path(method, lambda, T, rand, dt);
      if (m < 6) examples.push(s);
      let cnt = 0;
      for (let i = 0; i < s.length; i++) { if (s[i] <= t) cnt++; u.push(s[i] / T); }
      if (s.length >= K) {
        for (let i = 0; i < K; i++) { S[i + 1].push(s[i]); gaps.push(s[i] - (i ? s[i - 1] : 0)); }
      } else missingK++;
      Nt[m] = cnt; NT[m] = s.length;
    }
    return { gaps, S, Nt, NT, u, examples, missingK };
  }

  // ---- 3. Theoretical laws ---------------------------------------------------------------------------
  const expPDF = (x, l) => (x < 0 ? 0 : l * Math.exp(-l * x));
  const expCDF = (x, l) => (x < 0 ? 0 : 1 - Math.exp(-l * x));
  // Erlang(k, λ) = Gamma(k, rate λ): f(x) = λ^k x^{k−1} e^{−λx}/(k−1)!,  F(x) = P(k, λx) = 1 − Σ_{j<k} e^{−λx}(λx)^j/j!
  const erlangPDF = (x, k, l) => (x <= 0 ? (k === 1 && x === 0 ? l : 0) : Math.exp(k * Math.log(l) + (k - 1) * Math.log(x) - l * x - C.lnGamma(k)));
  const erlangCDF = (x, k, l) => (x <= 0 ? 0 : C.gammaP(k, l * x));
  const poisPMF = (n, mu) => (mu === 0 ? (n === 0 ? 1 : 0) : Math.exp(n * Math.log(mu) - mu - C.lnGamma(n + 1)));

  // ---- 4. Goodness of fit ------------------------------------------------------------------------------
  // Kolmogorov–Smirnov: D = sup_x |F_n(x) − F(x)|, p-value from Kolmogorov's limit law with Stephens' correction.
  function kolmogorovQ(z) {
    if (z < 0.27) return 1;
    let s = 0;
    for (let j = 1; j <= 100; j++) {
      const term = 2 * (j % 2 ? 1 : -1) * Math.exp(-2 * j * j * z * z);
      s += term;
      if (Math.abs(term) < 1e-12) break;
    }
    return Math.min(1, Math.max(0, s));
  }
  function ks(sample, cdf) {
    const x = Float64Array.from(sample).sort(), n = x.length;
    let D = 0;
    for (let i = 0; i < n; i++) {
      const F = cdf(x[i]);
      D = Math.max(D, (i + 1) / n - F, F - i / n);
    }
    const sn = Math.sqrt(n);
    return { n, D, p: kolmogorovQ((sn + 0.12 + 0.11 / sn) * D), sorted: x };
  }
  // Pearson χ² for counts against Poisson(μ): cells with expected < 5 are merged into the two tails.
  function chi2Poisson(counts, mu) {
    const M = counts.length;
    let max = 0;
    for (const c of counts) if (c > max) max = c;
    const obs = new Array(max + 1).fill(0);
    for (const c of counts) obs[c]++;
    // initial cells 0..max, the last one being "≥ max"
    const exp = obs.map((_, n) => M * poisPMF(n, mu));
    exp[max] = M * C.gammaP(max, mu); // P(N ≥ max) = P(S_max ≤ μ) for a rate-1 process = P(Gamma(max, 1) ≤ μ)
    if (max === 0) exp[0] = M;
    // merge from the left until expected ≥ 5, and from the right likewise
    const cells = [];
    let cur = null;
    for (let n = 0; n <= max; n++) {
      if (!cur) cur = { lo: n, hi: n, o: 0, e: 0 };
      cur.hi = n; cur.o += obs[n]; cur.e += exp[n];
      if (cur.e >= 5) { cells.push(cur); cur = null; }
    }
    if (cur) { if (cells.length) { const last = cells[cells.length - 1]; last.hi = cur.hi; last.o += cur.o; last.e += cur.e; } else cells.push(cur); }
    let X2 = 0;
    for (const c of cells) X2 += (c.o - c.e) ** 2 / c.e;
    const df = cells.length - 1;
    return { obs, cells, X2, df, p: df > 0 ? C.chi2SF(X2, df) : NaN };
  }

  function meanVar(v) {
    let m = 0, s = 0;
    for (const x of v) m += x;
    m /= v.length;
    for (const x of v) s += (x - m) ** 2;
    return { mean: m, var: s / (v.length - 1) };
  }

  // Memorylessness check: among the gaps longer than s, the excess T − s should again be Exp(λ).
  function excess(gaps, s) {
    const out = [];
    for (const g of gaps) if (g > s) out.push(g - s);
    return out;
  }

  root.Lab10Pois = { rng, pathGrid, pathExp, pathUniform, poissonDraw, path, simulate, expPDF, expCDF, erlangPDF, erlangCDF, poisPMF,
    kolmogorovQ, ks, chi2Poisson, meanVar, excess };
  if (typeof module !== "undefined") module.exports = root.Lab10Pois;
})(typeof window !== "undefined" ? window : globalThis);
