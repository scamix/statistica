// Lab 10 — least-squares parabola ŷ = a + b x + c x² and its R² (no DOM).
// Needs lab9/regress.js (Lab9Reg: rng, gauss, moments, fit, DATASETS, …).
"use strict";
(function (root) {
  const L9 = root.Lab9Reg;

  // Pearson correlation of two arrays.
  const corr = (u, v) => L9.moments(u, v).r;

  // Solve the 3×3 system A z = rhs by Gaussian elimination with partial pivoting; null if singular.
  function solve3(A, rhs) {
    const M = A.map((row, i) => [...row, rhs[i]]);
    for (let k = 0; k < 3; k++) {
      let p = k;
      for (let i = k + 1; i < 3; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
      if (Math.abs(M[p][k]) < 1e-12 * (1 + Math.abs(M[0][0]))) return null;
      [M[k], M[p]] = [M[p], M[k]];
      for (let i = k + 1; i < 3; i++) {
        const f = M[i][k] / M[k][k];
        for (let j = k; j < 4; j++) M[i][j] -= f * M[k][j];
      }
    }
    const z = [0, 0, 0];
    for (let i = 2; i >= 0; i--) {
      let s = M[i][3];
      for (let j = i + 1; j < 3; j++) s -= M[i][j] * z[j];
      z[i] = s / M[i][i];
    }
    return z;
  }

  // Regularized incomplete beta I_x(a, b) (continued fraction, Numerical Recipes §6.4), for the F test.
  function betacf(a, b, x) {
    const FPMIN = 1e-300;
    let c = 1, d = 1 - ((a + b) * x) / (a + 1);
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 300; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((a - 1 + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + 1 + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-14) break;
    }
    return h;
  }
  function lnGamma(x) { return root.Lab7Chi.lnGamma(x); }
  function ibeta(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
  }
  // P(F > f) for F ~ F(d1, d2).
  const fSF = (f, d1, d2) => (f <= 0 ? 1 : ibeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2));

  // ---- The least-squares parabola ---------------------------------------------------------------------
  // Minimise S(a, b, c) = Σ (y_i − a − b x_i − c x_i²)². The normal equations are
  //   [ n    Σx   Σx²  ] [a]   [ Σy   ]
  //   [ Σx   Σx²  Σx³  ] [b] = [ Σxy  ]
  //   [ Σx²  Σx³  Σx⁴  ] [c]   [ Σx²y ]
  // They are solved on u = (x − x̄)/s_x (same column space, far better conditioned), then mapped back.
  function fitParabola(xs, ys) {
    const n = xs.length, lin = L9.fit(xs, ys);
    const mx = lin.mx, sx = lin.sX || 1;
    const P = [0, 0, 0, 0, 0], Q = [0, 0, 0]; // Σu^k (k ≤ 4), Σu^k y (k ≤ 2)
    const raw = { x1: 0, x2: 0, x3: 0, x4: 0, y: 0, xy: 0, x2y: 0 };
    for (let i = 0; i < n; i++) {
      const u = (xs[i] - mx) / sx, y = ys[i], x = xs[i];
      let p = 1;
      for (let k = 0; k <= 4; k++) { P[k] += p; if (k <= 2) Q[k] += p * y; p *= u; }
      raw.x1 += x; raw.x2 += x * x; raw.x3 += x * x * x; raw.x4 += x * x * x * x; raw.y += y; raw.xy += x * y; raw.x2y += x * x * y;
    }
    const distinct = new Set(xs).size;
    const z = distinct >= 3 ? solve3([[P[0], P[1], P[2]], [P[1], P[2], P[3]], [P[2], P[3], P[4]]], Q) : null;
    const out = { n, lin, raw, distinct, ok: !!z };
    if (!z) return out;
    const [al, be, ga] = z;
    const c = ga / (sx * sx), b = be / sx - (2 * ga * mx) / (sx * sx), a = al - (be * mx) / sx + (ga * mx * mx) / (sx * sx);
    const yhat = new Array(n), e = new Array(n), x2 = new Array(n);
    let SSE = 0, se = 0, sxe = 0, sx2e = 0;
    for (let i = 0; i < n; i++) {
      const u = (xs[i] - mx) / sx;
      yhat[i] = al + be * u + ga * u * u;
      e[i] = ys[i] - yhat[i];
      x2[i] = xs[i] * xs[i];
      SSE += e[i] * e[i]; se += e[i]; sxe += xs[i] * e[i]; sx2e += x2[i] * e[i];
    }
    const SST = lin.SST, SSR = SST - SSE, R2 = 1 - SSE / SST;
    // Correlations between y, x and x² — the pieces of the two-regressor formula for R².
    const r1 = lin.r, r2 = corr(x2, ys), r12 = corr(xs, x2);
    const formula = (r1 * r1 + r2 * r2 - 2 * r1 * r2 * r12) / (1 - r12 * r12);
    const partial = (r2 - r1 * r12) / Math.sqrt((1 - r1 * r1) * (1 - r12 * r12)); // r_{y x² · x}
    const ryyhat = corr(ys, yhat);
    // Is the extra term worth it? F = (SSE_lin − SSE_par) / (SSE_par / (n − 3)) ~ F(1, n − 3) when c = 0.
    const df = n - 3, F = df > 0 ? (lin.SSE - SSE) / (SSE / df) : NaN;
    const R2adjLin = 1 - (lin.SSE / (n - 2)) / (SST / (n - 1)), R2adj = 1 - (SSE / df) / (SST / (n - 1));
    let SSR_check = 0;
    for (let i = 0; i < n; i++) SSR_check += (yhat[i] - lin.my) ** 2;
    return {
      ...out, a, b, c, yhat, e, SSE, SST, SSR, SSR_check, R2, R2lin: lin.R2, r: lin.r, r2, r12, formula, partial, ryyhat,
      normal: { se, sxe, sx2e }, F, df, pF: df > 0 ? fSF(F, 1, df) : NaN, R2adjLin, R2adj,
      vertex: c !== 0 ? -b / (2 * c) : NaN,
    };
  }

  // ---- Extra datasets (added to Lab 9's) --------------------------------------------------------------
  const { rng, gauss } = L9;
  function braking({ n, seed }) {
    // Stopping distance (m) vs speed (km/h): reaction distance ∝ v, braking distance ∝ v².
    const rand = rng(seed), xs = [], ys = [];
    for (let i = 0; i < n; i++) {
      const v = 20 + 110 * rand();
      xs.push(+v.toFixed(1)); ys.push(+((v / 3.6) * 1.0 + v * v / (2 * 3.6 * 3.6 * 7) + 4 * gauss(rand)).toFixed(1));
    }
    return [xs, ys];
  }
  function linearTruth({ n, seed }) {
    const rand = rng(seed), xs = [], ys = [];
    for (let i = 0; i < n; i++) { const x = 10 * rand(); xs.push(x); ys.push(1 + 2 * x + 3 * gauss(rand)); }
    return [xs, ys];
  }
  function symmetricDesign({ n, seed }) {
    // Evenly spaced x on [−3, 3]: Σ(x − x̄)³ = 0 and x̄ = 0, so x and x² are uncorrelated.
    const rand = rng(seed), xs = [], ys = [];
    for (let i = 0; i < n; i++) { const x = -3 + (6 * i) / Math.max(1, n - 1); xs.push(x); ys.push(1 + 0.8 * x + 0.3 * x * x + gauss(rand)); }
    return [xs, ys];
  }
  function twoLevels({ n, seed }) {
    // Only two distinct x values: x² is an exact affine function of x and the parabola is not determined.
    const rand = rng(seed), xs = [], ys = [];
    for (let i = 0; i < n; i++) { const x = i % 2 ? 4 : 1; xs.push(x); ys.push(2 + 0.5 * x + gauss(rand)); }
    return [xs, ys];
  }

  const EXTRA = [
    { id: "braking", label: "Simulated: stopping distance vs speed (truly quadratic)", xName: "speed (km/h)", yName: "stopping distance (m)", simulated: true,
      make: ({ n, seed }) => braking({ n, seed }),
      source: "d = v/3.6·(1 s reaction) + v²/(2·3.6²·7 m/s²) + N(0, 4²), v ~ U(20, 130) km/h. The true curve is a parabola through the origin." },
    { id: "lintruth", label: "Simulated: the truth is a straight line", xName: "x", yName: "y", simulated: true,
      make: ({ n, seed }) => linearTruth({ n, seed }),
      source: "Y = 1 + 2X + N(0, 3²), X ~ U(0, 10). The population c is 0: the parabola can only fit noise, so R² barely moves." },
    { id: "symm", label: "Simulated: symmetric design, x on [−3, 3]", xName: "x", yName: "y", simulated: true,
      make: ({ n, seed }) => symmetricDesign({ n, seed }),
      source: "x evenly spaced on [−3, 3], Y = 1 + 0.8x + 0.3x² + N(0, 1). Here r(x, x²) = 0, so R² = r²(y, x) + r²(y, x²) exactly." },
    { id: "twolev", label: "Simulated: only two distinct x values", xName: "x", yName: "y", simulated: true,
      make: ({ n, seed }) => twoLevels({ n, seed }),
      source: "x ∈ {1, 4}, Y = 2 + 0.5x + N(0, 1). With two distinct x the normal equations are singular: any parabola through the two group means fits, and R² = r²." },
  ];
  const DATASETS = [...L9.DATASETS.filter((d) => !d.custom), ...EXTRA, ...L9.DATASETS.filter((d) => d.custom)];

  // ---- Curvature sweep: y = x + γ x² + σ ε on a chosen interval, same noise for every γ -----------------
  function sweep({ lo, hi, n, sigma, gmax, seed, steps = 81 }) {
    const rand = rng(seed), xs = [], eps = [];
    for (let i = 0; i < n; i++) { xs.push(lo + ((hi - lo) * i) / (n - 1)); eps.push(gauss(rand)); }
    const out = [];
    for (let k = 0; k < steps; k++) {
      const g = -gmax + (2 * gmax * k) / (steps - 1);
      const ys = xs.map((x, i) => x + g * x * x + sigma * eps[i]);
      const f = fitParabola(xs, ys);
      out.push({ g, R2lin: f.R2lin, R2: f.R2 });
    }
    return { pts: out, r12: corr(xs, xs.map((x) => x * x)) };
  }

  // ---- Under a straight-line truth, how much R² does the parabola add by chance? ------------------------
  function nullGain({ n, M, seed }) {
    const rand = rng(seed), gains = new Float64Array(M), ratios = new Float64Array(M);
    let rej = 0;
    for (let m = 0; m < M; m++) {
      const xs = [], ys = [];
      for (let i = 0; i < n; i++) { const x = 10 * rand(); xs.push(x); ys.push(1 + 2 * x + 6 * gauss(rand)); }
      const f = fitParabola(xs, ys);
      gains[m] = f.R2 - f.R2lin;
      ratios[m] = gains[m] / (1 - f.R2lin); // = ΔSSE / SSE_lin ~ Beta(1/2, (n − 3)/2) under normal errors: mean 1/(n − 2)
      if (f.pF < 0.05) rej++;
    }
    return { gains, ratios, rej: rej / M };
  }

  root.Lab10Quad = { corr, solve3, ibeta, fSF, fitParabola, DATASETS, sweep, nullGain };
  if (typeof module !== "undefined") module.exports = root.Lab10Quad;
})(typeof window !== "undefined" ? window : globalThis);
