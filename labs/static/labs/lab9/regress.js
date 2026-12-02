// Lab 9 — correlation and least-squares regression: the numerical core (no DOM).
"use strict";
(function (root) {
  // ---- 1. Random numbers ----------------------------------------------------------------------------
  // mulberry32: a small seeded PRNG (same as Labs 7–8), so every simulation is reproducible.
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
  // Standard normal by Box–Muller.
  function gauss(rand) {
    let u = 0;
    while (u === 0) u = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  }

  // ---- 2. Moments ------------------------------------------------------------------------------------
  // Raw sums, means, deviation sums S_xx, S_yy, S_xy, (co)variances and r.
  // Deviation sums are computed in a second pass around the means (numerically safer than Σx² − n x̄²).
  function moments(xs, ys) {
    const n = xs.length;
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      const x = xs[i], y = ys[i];
      sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
    }
    const mx = sx / n, my = sy / n;
    let Sxx = 0, Syy = 0, Sxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      Sxx += dx * dx; Syy += dy * dy; Sxy += dx * dy;
    }
    const r = Sxx > 0 && Syy > 0 ? Sxy / Math.sqrt(Sxx * Syy) : NaN;
    return {
      n, sums: { x: sx, y: sy, xx: sxx, yy: syy, xy: sxy },
      mx, my, Sxx, Syy, Sxy,
      varX: Sxx / n, varY: Syy / n, cov: Sxy / n,            // descriptive (÷ n)
      sX: Math.sqrt(Sxx / n), sY: Math.sqrt(Syy / n),
      r,
    };
  }

  // ---- 3. The two least-squares lines ------------------------------------------------------------------
  // y on x:  ŷ = a + b x   minimises Σ (y − a − b x)²  →  b = S_xy / S_xx,  a = ȳ − b x̄
  // x on y:  x̂ = a' + b' y minimises Σ (x − a' − b' y)² →  b' = S_xy / S_yy, a' = x̄ − b' ȳ
  function fit(xs, ys) {
    const m = moments(xs, ys);
    const b = m.Sxx > 0 ? m.Sxy / m.Sxx : NaN, a = m.my - b * m.mx;
    const b2 = m.Syy > 0 ? m.Sxy / m.Syy : NaN, a2 = m.mx - b2 * m.my;
    // Geometric mean of the two regression coefficients, with the common sign of S_xy.
    const prod = b * b2;
    const geo = Math.sign(m.Sxy) * Math.sqrt(prod);
    // Variance decomposition for the regression of y on x.
    let SSE = 0, SSE2 = 0;
    for (let i = 0; i < m.n; i++) {
      const e = ys[i] - (a + b * xs[i]); SSE += e * e;
      const e2 = xs[i] - (a2 + b2 * ys[i]); SSE2 += e2 * e2;
    }
    const SST = m.Syy, SSR = SST - SSE;
    // Acute angle between the two lines in the (x, y) plane: slopes b and 1/b'.
    const k1 = b, k2 = 1 / b2;
    const theta = Number.isFinite(k2) ? Math.atan(Math.abs((k2 - k1) / (1 + k1 * k2))) : Math.PI / 2 - Math.atan(Math.abs(k1));
    return { ...m, a, b, a2, b2, prod, geo, SSE, SSR, SST, R2: SSR / SST, SSE2, theta };
  }

  // Sum of squared residuals S(a, b) of the line y = a + b x (for the loss-surface picture).
  function loss(xs, ys, a, b) {
    let s = 0;
    for (let i = 0; i < xs.length; i++) { const e = ys[i] - a - b * xs[i]; s += e * e; }
    return s;
  }

  // ---- 4. Datasets ------------------------------------------------------------------------------------
  // Anscombe (1973), "Graphs in statistical analysis", The American Statistician 27(1): 17–21.
  const ANS_X = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
  const ANSCOMBE = {
    I: [ANS_X, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]],
    II: [ANS_X, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]],
    III: [ANS_X, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]],
    IV: [[8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89]],
  };

  // Bivariate normal with correlation ρ: Y = μ_Y + σ_Y (ρ Z₁ + √(1 − ρ²) Z₂), X = μ_X + σ_X Z₁.
  function bivariateNormal({ n, rho, seed, mx = 0, my = 0, sx = 1, sy = 1 }) {
    const rand = rng(seed), xs = [], ys = [];
    const c = Math.sqrt(Math.max(0, 1 - rho * rho));
    for (let i = 0; i < n; i++) {
      const z1 = gauss(rand), z2 = gauss(rand);
      xs.push(mx + sx * z1);
      ys.push(my + sy * (rho * z1 + c * z2));
    }
    return [xs, ys];
  }

  // Simulated security data: hours an attacker spends on a target (X) and number of vulnerabilities
  // found (Y): Y = 2 + 0.6 X + noise, so the population correlation depends on the noise level.
  function hoursVulns({ n, seed }) {
    const rand = rng(seed), xs = [], ys = [];
    for (let i = 0; i < n; i++) {
      const x = 1 + 19 * rand();
      xs.push(+x.toFixed(1));
      ys.push(+(2 + 0.6 * x + 2.5 * gauss(rand)).toFixed(1));
    }
    return [xs, ys];
  }

  // X ~ U(−1, 1) and Y = X² + small noise: strongly dependent, yet r ≈ 0.
  function parabola({ n, seed }) {
    const rand = rng(seed), xs = [], ys = [];
    for (let i = 0; i < n; i++) {
      const x = 2 * rand() - 1;
      xs.push(x); ys.push(x * x + 0.03 * gauss(rand));
    }
    return [xs, ys];
  }

  // X ~ U(0, 10) and Y ~ Exp(1) independent: r should be close to 0, of order 1/√n.
  function independent({ n, seed }) {
    const rand = rng(seed), xs = [], ys = [];
    for (let i = 0; i < n; i++) { xs.push(10 * rand()); ys.push(-Math.log(1 - rand())); }
    return [xs, ys];
  }

  const DATASETS = [
    { id: "toy", label: "Worked example (5 points, by hand)", xName: "x", yName: "y",
      make: () => [[1, 2, 3, 4, 5], [2, 4, 5, 4, 5]],
      source: "Small enough to check every sum with pencil and paper." },
    ...Object.keys(ANSCOMBE).map((k) => ({
      id: "ans" + k, label: `Anscombe's quartet ${k}`, xName: "x", yName: "y", anscombe: true,
      make: () => ANSCOMBE[k].map((v) => v.slice()),
      source: "Anscombe (1973), The American Statistician 27(1): 17–21. All four sets share x̄, ȳ, s_x, s_y, r and the line ŷ = 3 + 0.5x.",
    })),
    { id: "hours", label: "Simulated: attack hours vs vulnerabilities found", xName: "hours", yName: "vulnerabilities", simulated: true,
      make: ({ n, seed }) => hoursVulns({ n, seed }),
      source: "Y = 2 + 0.6·X + N(0, 2.5²), X ~ U(1, 20). Population ρ ≈ 0.70." },
    { id: "binorm", label: "Simulated: bivariate normal with correlation ρ", xName: "X", yName: "Y", simulated: true, hasRho: true,
      make: ({ n, seed, rho }) => bivariateNormal({ n, seed, rho, mx: 50, my: 100, sx: 10, sy: 20 }),
      source: "X ~ N(50, 10²), Y ~ N(100, 20²), Corr(X, Y) = ρ. Population lines: b = 2ρ, b' = ρ/2, so b·b' = ρ²." },
    { id: "indep", label: "Simulated: X, Y independent (uniform, exponential)", xName: "X", yName: "Y", simulated: true,
      make: ({ n, seed }) => independent({ n, seed }),
      source: "X ~ U(0, 10), Y ~ Exp(1), drawn independently: Cov(X, Y) = 0, so r fluctuates around 0 with spread ≈ 1/√n." },
    { id: "parab", label: "Simulated: Y = X² (dependent but uncorrelated)", xName: "X", yName: "Y", simulated: true,
      make: ({ n, seed }) => parabola({ n, seed }),
      source: "X ~ U(−1, 1), Y = X² + N(0, 0.03²): Y is a function of X, yet Cov(X, X²) = E[X³] = 0." },
    { id: "custom", label: "Your own data (CSV)", xName: "X", yName: "Y", custom: true, source: "" },
  ];

  const SAMPLE_CSV = [
    "student,hours_studied,exam_score",
    "s01,2,52", "s02,3,55", "s03,5,61", "s04,6,58", "s05,7,67", "s06,8,70",
    "s07,9,66", "s08,10,74", "s09,12,79", "s10,13,77", "s11,15,85", "s12,16,88",
  ].join("\n");

  // ---- 5. CSV parsing -----------------------------------------------------------------------------------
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
    if (!lines.length) return { columns: [], rows: [], delim: "," };
    const first = lines[0];
    const delim = ["\t", ";", ","].map((d) => [d, first.split(d).length]).sort((p, q) => q[1] - p[1])[0][0];
    const rows = lines.map((l) => splitLine(l, delim));
    const width = Math.max(...rows.map((r) => r.length));
    const columns = header ? rows.shift().map((h, i) => h || `column ${i + 1}`) : Array.from({ length: width }, (_, i) => `column ${i + 1}`);
    while (columns.length < width) columns.push(`column ${columns.length + 1}`);
    return { columns, rows: rows.map((r) => columns.map((_, i) => r[i] ?? "")), delim };
  }
  // Numeric value of a cell; with ";" or tab separators a decimal comma is accepted.
  function num(s, delim) {
    const t = delim === "," ? s : s.replace(",", ".");
    return t === "" ? NaN : Number(t);
  }
  // For each column: is it numeric in at least 80% of the rows?
  function numericColumns(csv) {
    return csv.columns.map((_, j) => csv.rows.filter((r) => Number.isFinite(num(r[j], csv.delim))).length >= Math.max(2, 0.8 * csv.rows.length));
  }

  // ---- 6. Independence ⇒ uncorrelation, exactly, on a discrete joint law ---------------------------------
  // Given the marginals (values, probabilities) of X and Y, build the product law p_ij = p_i q_j and
  // compute E[X], E[Y], E[XY] and Cov(X, Y) term by term.
  function productLaw(xv, px, yv, py) {
    const P = px.map((pi) => py.map((qj) => pi * qj));
    return expectations(xv, yv, P);
  }
  function expectations(xv, yv, P) {
    let EX = 0, EY = 0, EXY = 0, EX2 = 0, EY2 = 0, tot = 0;
    const pX = P.map((row) => row.reduce((s, v) => s + v, 0));
    const pY = yv.map((_, j) => P.reduce((s, row) => s + row[j], 0));
    P.forEach((row, i) => row.forEach((p, j) => { tot += p; EXY += xv[i] * yv[j] * p; }));
    pX.forEach((p, i) => { EX += xv[i] * p; EX2 += xv[i] * xv[i] * p; });
    pY.forEach((q, j) => { EY += yv[j] * q; EY2 += yv[j] * yv[j] * q; });
    const cov = EXY - EX * EY, vX = EX2 - EX * EX, vY = EY2 - EY * EY;
    const factorizes = P.every((row, i) => row.every((p, j) => Math.abs(p - pX[i] * pY[j]) < 1e-12));
    return { P, pX, pY, tot, EX, EY, EXY, cov, vX, vY, rho: cov / Math.sqrt(vX * vY), factorizes };
  }

  // ---- 7. Sampling distribution of r under independence ----------------------------------------------------
  // M samples of size n of independent (X, Y); returns the M values of r.
  function nullR({ n, M, seed, gen = "unifexp" }) {
    const rand = rng(seed), rs = new Float64Array(M);
    const xs = new Float64Array(n), ys = new Float64Array(n);
    for (let m = 0; m < M; m++) {
      for (let i = 0; i < n; i++) {
        if (gen === "normal") { xs[i] = gauss(rand); ys[i] = gauss(rand); } else { xs[i] = 10 * rand(); ys[i] = -Math.log(1 - rand()); }
      }
      rs[m] = moments(xs, ys).r;
    }
    return rs;
  }

  root.Lab9Reg = { rng, gauss, moments, fit, loss, ANSCOMBE, DATASETS, SAMPLE_CSV, parseCSV, num, numericColumns,
    bivariateNormal, productLaw, expectations, nullR };
})(typeof window !== "undefined" ? window : globalThis);
