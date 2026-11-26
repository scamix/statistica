// Lab 8, part 1: simulations for the modes of convergence and for the √n scaling.
(function (root) {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Standard normal by Box–Muller (one value per call, the second one is cached).
  function normalGen(rand) {
    let spare = null;
    return function () {
      if (spare !== null) { const s = spare; spare = null; return s; }
      let u = 0;
      while (u === 0) u = rand();
      const r = Math.sqrt(-2 * Math.log(u)), th = 2 * Math.PI * rand();
      spare = r * Math.sin(th);
      return r * Math.cos(th);
    };
  }

  // Standard normal cdf (Abramowitz–Stegun 7.1.26, error < 1.5e-7), as in Lab 4.
  function Phi(z) {
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    const erf = 1 - poly * Math.exp(-(z * z) / 2);
    return 0.5 * (1 + (z >= 0 ? erf : -erf));
  }

  // ---------- Sequences X_n(ω) and their candidate limit X(ω) ----------
  // Each `path(rand, gauss, N)` returns { x: X_1..X_N (index 0 unused), lim: X(ω) }.
  const SEQUENCES = [
    {
      id: "typewriter",
      label: "A — sliding indicators X_n = 1{U ∈ I_n}",
      limit: "X = 0",
      yRange: [-0.15, 1.15],
      limitCdf: (x) => (x >= 0 ? 1 : 0),
      verdict: { as: false, p: true, l2: true, d: true },
      note: "I_n sweeps [0, 1] again and again with intervals of length 1/k: [0,1], [0,½], [½,1], [0,⅓], … " +
        "P(X_n ≠ 0) = |I_n| → 0 and E[X_n²] = |I_n| → 0, so X_n → 0 in probability and in L². But every ω is covered once in every sweep, " +
        "so each path X_n(ω) equals 1 infinitely often: X_n(ω) converges for no ω. No a.s. convergence.",
      path(rand, gauss, N) {
        const U = rand(), x = new Float64Array(N + 1);
        let n = 1;
        for (let k = 1; n <= N; k++) for (let j = 0; j < k && n <= N; j++, n++) x[n] = U >= j / k && U < (j + 1) / k ? 1 : 0;
        return { x, lim: 0 };
      },
    },
    {
      id: "spike",
      label: "B — growing spikes X_n = n·1{U < 1/n}",
      limit: "X = 0",
      yRange: [-0.3, 6],
      limitCdf: (x) => (x >= 0 ? 1 : 0),
      verdict: { as: true, p: true, l2: false, d: true },
      note: "For every ω with U > 0, X_n(ω) = 0 as soon as n > 1/U: X_n → 0 almost surely (hence in probability and in distribution). " +
        "But E[X_n²] = n²·(1/n) = n → ∞ (and even E[X_n] = 1 for all n): the rare spikes carry all the mass, so there is no L² (nor L¹) convergence.",
      path(rand, gauss, N) {
        const U = rand(), x = new Float64Array(N + 1);
        for (let n = 1; n <= N; n++) x[n] = U < 1 / n ? n : 0;
        return { x, lim: 0 };
      },
    },
    {
      id: "flip",
      label: "C — flipped normal X_n = (−1)ⁿ·X, X ~ N(0, 1)",
      limit: "X (the same normal)",
      yRange: [-3, 3],
      limitCdf: Phi,
      verdict: { as: false, p: false, l2: false, d: true },
      note: "Every X_n has exactly the N(0, 1) law (the normal is symmetric), so X_n → X in distribution trivially. " +
        "But for odd n, |X_n − X| = 2|X|: P(|X_n − X| > ε) = P(|X| > ε/2) does not go to 0. Convergence in distribution only speaks about laws, not about the values of the variables.",
      path(rand, gauss, N) {
        const X = gauss(), x = new Float64Array(N + 1);
        for (let n = 1; n <= N; n++) x[n] = n % 2 ? -X : X;
        return { x, lim: X };
      },
    },
    {
      id: "mean",
      label: "D — sample mean X̄_n of i.i.d. Exp(1)",
      limit: "X = μ = 1",
      yRange: [0, 3],
      limitCdf: (x) => (x >= 1 ? 1 : 0),
      verdict: { as: true, p: true, l2: true, d: true },
      note: "The well-behaved case: μ = σ² = 1. E[(X̄_n − 1)²] = σ²/n → 0 (L², whence the weak LLN by Chebyshev), " +
        "the strong LLN gives a.s. convergence, and the law of X̄_n piles up on the point 1 (convergence in distribution to the constant μ).",
      path(rand, gauss, N) {
        const x = new Float64Array(N + 1);
        let s = 0;
        for (let n = 1; n <= N; n++) { s += -Math.log(1 - rand()); x[n] = s / n; }
        return { x, lim: 1 };
      },
    },
  ];

  // Simulate M paths up to N. For each n estimate
  //   p[n]    = P(|X_n − X| > ε)                         (convergence in probability)
  //   tail[n] = P(max_{n ≤ k ≤ N} |X_k − X| > ε)         (a.s. criterion, truncated at the horizon N)
  //   mse[n]  = E|X_n − X|²                              (L²)
  // and keep the values of X_n at three checkpoints for the empirical cdfs (distribution).
  function simulateModes(id, N, M, eps, seed, keep = 8) {
    const seq = SEQUENCES.find((s) => s.id === id);
    const rand = mulberry32(seed), gauss = normalGen(rand);
    const exceed = new Float64Array(N + 1), tailCnt = new Float64Array(N + 1), sq = new Float64Array(N + 1);
    const checks = [...new Set([Math.max(1, Math.round(N / 100)), Math.max(1, Math.round(N / 10)), N])];
    const samples = checks.map(() => new Float64Array(M));
    const paths = [];
    for (let m = 0; m < M; m++) {
      const { x, lim } = seq.path(rand, gauss, N);
      let run = 0;
      for (let n = N; n >= 1; n--) {
        const d = Math.abs(x[n] - lim);
        if (d > eps) exceed[n]++;
        sq[n] += d * d;
        run = Math.max(run, d);
        if (run > eps) tailCnt[n]++;
      }
      checks.forEach((c, i) => { samples[i][m] = x[c]; });
      if (m < keep) paths.push({ x, lim });
    }
    for (let n = 1; n <= N; n++) { exceed[n] /= M; tailCnt[n] /= M; sq[n] /= M; }
    return { seq, N, M, eps, p: exceed, tail: tailCnt, mse: sq, checks, samples, paths };
  }

  // ---------- √n scaling: sample means of several processes ----------
  // All finite-variance models have μ = 0 or 1 and marginal variance σ² = 1.
  const MODELS = [
    { id: "iid", label: "i.i.d. Exp(1)", mu: 1, finite: true },
    { id: "ar1", label: "AR(1), correlation ρ between neighbours", mu: 0, finite: true },
    { id: "equi", label: "equicorrelated: X_t = √ρ·W + √(1−ρ)·Z_t", mu: 0, finite: true },
    { id: "cauchy", label: "i.i.d. standard Cauchy (no mean, no variance)", mu: 0, finite: false },
  ];

  // Theoretical Var(X̄_n).
  function varMean(id, n, rho) {
    if (id === "iid") return 1 / n;
    if (id === "equi") return rho + (1 - rho) / n;
    if (id === "ar1") {
      let s = n, rk = 1;
      for (let k = 1; k < n; k++) { rk *= rho; s += 2 * (n - k) * rk; }
      return s / (n * n);
    }
    return Infinity;
  }

  const NS = Array.from({ length: 13 }, (_, i) => 2 ** i); // 1 … 4096

  function simulateScaling(id, rho, R, seed) {
    const rand = mulberry32(seed), gauss = normalGen(rand);
    const nmax = NS[NS.length - 1];
    const means = NS.map(() => new Float64Array(R));
    const a = Math.sqrt(1 - rho * rho), sr = Math.sqrt(rho), s1r = Math.sqrt(1 - rho);
    for (let r = 0; r < R; r++) {
      let s = 0, c = 0, prev = gauss();
      const W = gauss();
      for (let t = 1; t <= nmax; t++) {
        let x;
        if (id === "iid") x = -Math.log(1 - rand());
        else if (id === "ar1") { x = t === 1 ? prev : rho * prev + a * gauss(); prev = x; }
        else if (id === "equi") x = sr * W + s1r * gauss();
        else x = Math.tan(Math.PI * (rand() - 0.5));
        s += x;
        if (t === NS[c]) means[c++][r] = s / t;
      }
    }
    const model = MODELS.find((m) => m.id === id);
    const rows = NS.map((n, i) => {
      const xs = means[i];
      let m1 = 0;
      for (const v of xs) m1 += v;
      m1 /= R;
      let v2 = 0;
      for (const v of xs) v2 += (v - m1) ** 2;
      const sd = Math.sqrt(v2 / (R - 1));
      const sorted = Float64Array.from(xs).sort();
      const iqr = (sorted[Math.floor(0.75 * (R - 1))] - sorted[Math.floor(0.25 * (R - 1))]) / 1.349;
      const vt = varMean(id, n, rho);
      return { n, sd, iqr, spread: model.finite ? sd : iqr, theory: Math.sqrt(vt), neff: model.finite ? 1 / vt : NaN };
    });
    return { model, rho, R, rows, means };
  }

  root.Lab8Conv = { mulberry32, normalGen, Phi, SEQUENCES, simulateModes, MODELS, NS, varMean, simulateScaling };
})(window);
