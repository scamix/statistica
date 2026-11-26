// UI for Lab 8: modes of convergence, the √n scaling, and Bayesian updating.
(function () {
  const el = (id) => document.getElementById(id);
  const C = Lab8Conv, B = Lab8Bayes;
  const MUTED = "#5b6475", GRID = "#e2e6ee", RED = "#d9482b", ACCENT = "#2b5fd9", ORANGE = "#d98a2b";
  const GREEN = "#2b9d6a", PURPLE = "#7a4fd1", GREY = "#8a94a6";
  const PALETTE = [ACCENT, ORANGE, GREEN, RED, PURPLE, "#1f9bb5", "#b5487a", GREY];
  const fmt = (x, d = 4) => (Number.isNaN(x) ? "—" : !isFinite(x) ? (x > 0 ? "∞" : "−∞") : x === 0 ? "0" : Math.abs(x) >= 1e5 || Math.abs(x) < 1e-3 ? x.toExponential(d - 1) : Number(x.toPrecision(d)).toString());
  const pct = (v, d = 1) => (Number.isFinite(v) ? (100 * v).toFixed(d) + "%" : "—");
  const yes = (b) => (b ? "✔ yes" : "✘ no");
  const num = (id, lo, hi, def) => { const v = parseFloat(el(id).value); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : def; };
  const int = (id, lo, hi, def) => Math.round(num(id, lo, hi, def));

  // ---------- canvas helpers (same style as Labs 4–7) ----------
  function setup(canvas) {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = "11px sans-serif";
    return { ctx, w, h, pad: { l: 50, r: 10, t: 10, b: 24 } };
  }

  function axes({ ctx, w, h, pad }, x0, x1, y0, y1, xlabel, { logx = false, logy = false } = {}) {
    const tx = logx ? Math.log10 : (v) => v, ty = logy ? Math.log10 : (v) => v;
    const [a0, a1, b0, b1] = [tx(x0), tx(x1), ty(y0), ty(y1)];
    const X = (x) => pad.l + ((tx(x) - a0) / (a1 - a0)) * (w - pad.l - pad.r);
    const Y = (y) => h - pad.b - ((ty(y) - b0) / (b1 - b0)) * (h - pad.t - pad.b);
    ctx.strokeStyle = GRID; ctx.fillStyle = MUTED; ctx.lineWidth = 1;
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const b = b0 + ((b1 - b0) * i) / 4, y = logy ? 10 ** b : b;
      ctx.beginPath(); ctx.moveTo(pad.l, Y(y)); ctx.lineTo(w - pad.r, Y(y)); ctx.stroke();
      ctx.fillText(logy ? fmt(Number(y.toPrecision(2)), 2) : fmt(y, 3), pad.l - 4, Y(y) + 4);
    }
    ctx.textAlign = "center";
    for (let i = 0; i <= 4; i++) {
      const a = a0 + ((a1 - a0) * i) / 4, x = logx ? 10 ** a : a;
      ctx.fillText(logx ? fmt(Number(x.toPrecision(2)), 2) : fmt(x, 3), X(x), h - pad.b + 14);
    }
    if (xlabel) { ctx.textAlign = "right"; ctx.fillText(xlabel, w - pad.r, h - 2); }
    return { X, Y };
  }

  function legend(c, items, right = false, bottom = false) {
    c.ctx.font = "12px sans-serif"; c.ctx.textAlign = right ? "right" : "left";
    const top = bottom ? c.h - c.pad.b - 8 - 15 * items.length : c.pad.t;
    items.forEach(([label, color], i) => {
      c.ctx.fillStyle = color;
      c.ctx.fillText(right ? `${label} ●` : `● ${label}`, right ? c.w - c.pad.r - 6 : c.pad.l + 8, top + 14 + 15 * i);
    });
  }

  // Polyline through (xs[i], ys[i]); non-finite points (or ≤ 0 on a log axis) break the line.
  function line(c, X, Y, xs, ys, color, { width = 1.8, dash = null, logy = false } = {}) {
    c.ctx.strokeStyle = color; c.ctx.lineWidth = width; c.ctx.setLineDash(dash || []);
    c.ctx.beginPath();
    let pen = false;
    for (let i = 0; i < xs.length; i++) {
      const y = ys[i];
      if (!isFinite(y) || (logy && y <= 0)) { pen = false; continue; }
      pen ? c.ctx.lineTo(X(xs[i]), Y(y)) : c.ctx.moveTo(X(xs[i]), Y(y));
      pen = true;
    }
    c.ctx.stroke(); c.ctx.setLineDash([]);
  }

  function curve(c, X, Y, fn, x0, x1, color, opts = {}, steps = 500) {
    const xs = [], ys = [];
    for (let i = 0; i <= steps; i++) { const x = x0 + ((x1 - x0) * i) / steps; xs.push(x); ys.push(fn(x)); }
    line(c, X, Y, xs, ys, color, opts);
  }

  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  // ======================================================================
  // Part 1a — modes of convergence
  // ======================================================================
  let modes = null;

  function drawModes() {
    const r = modes, N = r.N, ns = range(1, N), seq = r.seq;
    // Paths
    let c = setup(el("cv-paths"));
    let [y0, y1] = seq.yRange;
    let ax = axes(c, 1, N, y0, y1, "n (log scale)", { logx: true });
    if (seq.id !== "flip") {
      const lim = r.paths[0].lim;
      c.ctx.fillStyle = "rgba(43,157,106,0.12)";
      c.ctx.fillRect(ax.X(1), ax.Y(lim + r.eps), ax.X(N) - ax.X(1), ax.Y(lim - r.eps) - ax.Y(lim + r.eps));
    }
    r.paths.forEach((p, i) => {
      const ys = ns.map((n) => Math.max(y0, Math.min(y1, p.x[n])));
      line(c, ax.X, ax.Y, ns, ys, PALETTE[i % PALETTE.length], { width: 1.1 });
      if (seq.id === "flip") line(c, ax.X, ax.Y, [1, N], [p.lim, p.lim], PALETTE[i % PALETTE.length], { width: 0.8, dash: [4, 3] });
    });
    // Probabilities
    c = setup(el("cv-prob"));
    ax = axes(c, 1, N, 0, 1, "n (log scale)", { logx: true });
    line(c, ax.X, ax.Y, ns, ns.map((n) => r.p[n]), ACCENT);
    line(c, ax.X, ax.Y, ns, ns.map((n) => r.tail[n]), RED);
    legend(c, [["P(|Xₙ − X| > ε)  → 0 ⇔ in probability", ACCENT], ["P(max over k ≥ n of |Xₖ − X| > ε)  → 0 ⇔ a.s.", RED]], true);
    // Mean square
    c = setup(el("cv-mse"));
    const pos = ns.map((n) => r.mse[n]).filter((v) => v > 0);
    const lo = pos.length ? 10 ** Math.floor(Math.log10(Math.min(...pos))) : 1e-3, hi = pos.length ? 10 ** Math.ceil(Math.log10(Math.max(...pos)) + 0.01) : 1;
    ax = axes(c, 1, N, lo, Math.max(hi, lo * 10), "n (log scale)", { logx: true, logy: true });
    if (seq.id === "flip") {
      c.ctx.fillStyle = ACCENT;
      ns.forEach((n) => { if (r.mse[n] > 0 && n % 2) c.ctx.fillRect(ax.X(n) - 1, ax.Y(r.mse[n]) - 1, 2, 2); });
    } else line(c, ax.X, ax.Y, ns, ns.map((n) => r.mse[n]), ACCENT, { logy: true });
    legend(c, [["E|Xₙ − X|²  → 0 ⇔ in L²", ACCENT]], true);
    // CDFs
    c = setup(el("cv-cdf"));
    const all = r.samples.flatMap((s) => Array.from(s));
    let xa = Math.min(...all, seq.id === "flip" ? -3 : 0), xb = Math.max(...all, seq.id === "flip" ? 3 : 1);
    if (seq.id === "spike") xb = Math.min(xb, 5);
    if (seq.id === "mean") { xa = 0; xb = 3; }
    const padx = 0.05 * (xb - xa); xa -= padx; xb += padx;
    ax = axes(c, xa, xb, 0, 1, "x");
    curve(c, ax.X, ax.Y, seq.limitCdf, xa, xb, "#1d2330", { width: 2.2, dash: [5, 4] }, 800);
    const cols = [ORANGE, PURPLE, ACCENT];
    r.samples.forEach((s, i) => {
      const sorted = Float64Array.from(s).sort(), m = sorted.length;
      curve(c, ax.X, ax.Y, (x) => { let lo2 = 0, hi2 = m; while (lo2 < hi2) { const mid = (lo2 + hi2) >> 1; sorted[mid] <= x ? (lo2 = mid + 1) : (hi2 = mid); } return lo2 / m; }, xa, xb, cols[i + 3 - r.samples.length], {}, 800);
    });
    legend(c, [...r.checks.map((n, i) => [`empirical cdf of Xₙ, n = ${n}`, cols[i + 3 - r.checks.length]]), ["cdf of the limit X", "#1d2330"]], true, true);
  }

  function runModes() {
    const id = el("seq").value, N = int("hor", 50, 5000, 1000), M = int("paths", 100, 20000, 2000);
    const eps = num("eps", 0.001, 10, 0.1), seed = int("seed1", 0, 2 ** 31, 1);
    modes = C.simulateModes(id, N, M, eps, seed);
    const seq = modes.seq, v = seq.verdict;
    el("seq-note").innerHTML = `<strong>${seq.label}</strong>, limit ${seq.limit}. ${seq.note}`;
    const at = [...new Set([10, Math.round(N / 10), Math.round(N / 4), N].filter((n) => n >= 1 && n <= N))];
    el("tbl-modes").innerHTML =
      `<thead><tr><th>n</th>${at.map((n) => `<th>${n}</th>`).join("")}<th>Converges? (theory)</th></tr></thead><tbody>` +
      `<tr><td>P(|Xₙ − X| &gt; ε)</td>${at.map((n) => `<td>${fmt(modes.p[n], 3)}</td>`).join("")}<td>${yes(v.p)} in probability</td></tr>` +
      `<tr><td>P(max<sub>n≤k≤N</sub> |X<sub>k</sub> − X| &gt; ε)</td>${at.map((n) => `<td>${fmt(modes.tail[n], 3)}</td>`).join("")}<td>${yes(v.as)} almost surely</td></tr>` +
      `<tr><td>E|Xₙ − X|²</td>${at.map((n) => `<td>${fmt(modes.mse[n], 3)}</td>`).join("")}<td>${yes(v.l2)} in L²</td></tr>` +
      `<tr><td>law of Xₙ vs law of X</td>${at.map(() => "<td>see cdf plot</td>").join("")}<td>${yes(v.d)} in distribution</td></tr></tbody>`;
    drawModes();
  }

  // ======================================================================
  // Part 1b — the √n scaling
  // ======================================================================
  let scale = null;

  function drawScale() {
    const r = scale, rows = r.rows;
    let c = setup(el("cv-scale"));
    const vals = rows.flatMap((x) => [x.spread, x.theory]).filter((v) => isFinite(v) && v > 0);
    const ax = axes(c, 1, rows[rows.length - 1].n, 10 ** Math.floor(Math.log10(Math.min(...vals, 0.01))), 10 ** Math.ceil(Math.log10(Math.max(...vals)) + 0.01), "n (log scale)", { logx: true, logy: true });
    const ns = rows.map((x) => x.n);
    line(c, ax.X, ax.Y, ns, ns.map((n) => 1 / Math.sqrt(n)), GREY, { dash: [5, 4] });
    if (r.model.finite) line(c, ax.X, ax.Y, ns, rows.map((x) => x.theory), GREEN, { width: 1.4 });
    line(c, ax.X, ax.Y, ns, rows.map((x) => x.spread), ACCENT);
    c.ctx.fillStyle = ACCENT;
    rows.forEach((x) => { c.ctx.beginPath(); c.ctx.arc(ax.X(x.n), ax.Y(x.spread), 3, 0, 2 * Math.PI); c.ctx.fill(); });
    legend(c, [[r.model.finite ? "simulated sd(X̄ₙ)" : "simulated IQR(X̄ₙ)/1.349", ACCENT], ...(r.model.finite ? [["theoretical √Var(X̄ₙ)", GREEN]] : []), ["σ/√n with σ = 1 (slope −½)", GREY]], true);

    // Histogram of Zₙ = √n (X̄ₙ − μ)/σ at the chosen n
    const i = C.NS.indexOf(parseInt(el("hist-n").value, 10));
    const n = C.NS[i], xs = r.means[i];
    c = setup(el("cv-hist"));
    const K = 50, a = -5, b = 5, w = (b - a) / K, counts = new Array(K).fill(0);
    let out = 0;
    for (const v of xs) { const z = Math.sqrt(n) * (v - r.model.mu); const k = Math.floor((z - a) / w); k >= 0 && k < K ? counts[k]++ : out++; }
    const dens = counts.map((x) => x / (xs.length * w));
    const ax2 = axes(c, a, b, 0, Math.max(0.45, ...dens) * 1.05, "z");
    c.ctx.fillStyle = "rgba(43,95,217,0.3)"; c.ctx.strokeStyle = "rgba(43,95,217,0.7)";
    dens.forEach((d, k) => { const x0 = ax2.X(a + k * w), x1 = ax2.X(a + (k + 1) * w); c.ctx.fillRect(x0, ax2.Y(d), x1 - x0, ax2.Y(0) - ax2.Y(d)); c.ctx.strokeRect(x0, ax2.Y(d), x1 - x0, ax2.Y(0) - ax2.Y(d)); });
    curve(c, ax2.X, ax2.Y, (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI), a, b, RED);
    legend(c, [[`√n(X̄ₙ − μ)/σ, n = ${n}`, ACCENT], ["N(0, 1) density", RED], [`outside [−5, 5]: ${pct(out / xs.length)}`, MUTED]], true);
  }

  function runScale() {
    const id = el("model").value, rho = num("rho", 0, 0.99, 0.5), R = int("reps", 200, 20000, 2000), seed = int("seed2", 0, 2 ** 31, 7);
    scale = C.simulateScaling(id, id === "iid" || id === "cauchy" ? 0 : rho, R, seed);
    const fin = scale.model.finite;
    el("th-spread").textContent = fin ? "sd(X̄ₙ)" : "IQR(X̄ₙ)/1.349";
    el("tbl-scale").innerHTML = scale.rows.map((x) =>
      `<tr><td>${x.n}</td><td>${fmt(x.spread, 4)}</td><td>${fin ? fmt(x.theory, 4) : "∞"}</td><td>${fmt(x.spread * Math.sqrt(x.n), 4)}</td><td>${fin ? fmt(x.neff, 4) : "—"}</td></tr>`).join("");
    drawScale();
  }

  // ======================================================================
  // Part 2a — diagnostic test / intrusion alarm
  // ======================================================================
  let diag = null;

  function drawPPV() {
    const { sens, fpr, prev } = diag;
    const c = setup(el("cv-ppv"));
    const ax = axes(c, 1e-5, 0.5, 0, 1, "prior P(H) (log scale)", { logx: true });
    const f1 = (p) => B.diagnostic(p, sens, fpr).ppv;
    const f2 = (p) => { const o = (p / (1 - p)) * (sens / fpr) ** 2; return o / (1 + o); };
    const xs = [], y1 = [], y2 = [];
    for (let i = 0; i <= 300; i++) { const p = 10 ** (-5 + (i / 300) * Math.log10(0.5 / 1e-5)); xs.push(p); y1.push(f1(p)); y2.push(f2(p)); }
    line(c, ax.X, ax.Y, xs, y1, ACCENT);
    line(c, ax.X, ax.Y, xs, y2, ORANGE, { dash: [5, 4] });
    c.ctx.fillStyle = RED; c.ctx.beginPath(); c.ctx.arc(ax.X(prev), ax.Y(f1(prev)), 4, 0, 2 * Math.PI); c.ctx.fill();
    legend(c, [["P(H | +) after one positive", ACCENT], ["P(H | +, +) after two independent positives", ORANGE], ["current prior", RED]]);
  }

  function runDiag() {
    const prev = num("prev", 1e-6, 0.999, 0.001), sens = num("sens", 0.001, 1, 0.99), fpr = num("fpr", 1e-6, 0.999, 0.01);
    const d = B.diagnostic(prev, sens, fpr);
    diag = { prev, sens, fpr };
    const r = (x) => Math.round(x).toLocaleString("en");
    el("tbl-diag").innerHTML =
      `<thead><tr><th>out of ${d.N.toLocaleString("en")}</th><th>alarm (+)</th><th>no alarm (−)</th><th>total</th></tr></thead><tbody>` +
      `<tr><th>H: real intrusion</th><td>${r(d.tp)}</td><td>${r(d.fn)}</td><td>${r(d.tp + d.fn)}</td></tr>` +
      `<tr><th>not H: normal traffic</th><td>${r(d.fp)}</td><td>${r(d.tn)}</td><td>${r(d.fp + d.tn)}</td></tr>` +
      `<tr class="tot"><th>total</th><td>${r(d.tp + d.fp)}</td><td>${r(d.fn + d.tn)}</td><td>${r(d.N)}</td></tr></tbody>`;
    el("diag-out").innerHTML =
      `<p>P(+) = P(+|H)P(H) + P(+|¬H)P(¬H) = ${fmt(sens, 4)}·${fmt(prev, 4)} + ${fmt(fpr, 4)}·${fmt(1 - prev, 4)} = <strong>${fmt(d.pos, 4)}</strong></p>` +
      `<p>P(H | +) = P(+|H)P(H) / P(+) = <strong>${pct(d.ppv, 2)}</strong>: of the ${r(d.tp + d.fp)} alarms, only ${r(d.tp)} are real.` +
      ` P(¬H | −) = ${pct(d.npv, 4)}. Likelihood ratio LR⁺ = P(+|H)/P(+|¬H) = ${fmt(d.lr, 4)}.</p>`;
    el("tbl-diag-seq").innerHTML = d.seq.map((s) => `<tr><td>${s.k}</td><td>${fmt(s.post / (1 - s.post), 4)}</td><td>${pct(s.post, 3)}</td></tr>`).join("");
    drawPPV();
  }

  // ======================================================================
  // Part 2b — Beta–Binomial
  // ======================================================================
  let beta = null;

  function priorAB() {
    const id = el("prior").value;
    if (id === "custom") return { a: num("prior-a", 0.01, 1e4, 1), b: num("prior-b", 0.01, 1e4, 1), label: "Custom" };
    return B.PRIORS.find((p) => p.id === id);
  }

  function drawBeta() {
    const { pr, k, n, theta, stream } = beta;
    const post = B.posterior(pr.a, pr.b, k, n);
    let c = setup(el("cv-beta"));
    const fp = (t) => B.betaPdf(t, pr.a, pr.b), fl = (t) => B.likelihoodDensity(t, k, n), fq = (t) => B.betaPdf(t, post.A, post.B);
    let ymax = 0;
    for (let i = 1; i < 200; i++) { const t = i / 200; ymax = Math.max(ymax, fp(t), fl(t), fq(t)); }
    ymax = Math.min(ymax * 1.08, 60);
    const ax = axes(c, 0, 1, 0, ymax, "θ");
    const clip = (f) => (t) => Math.min(f(t), ymax);
    c.ctx.fillStyle = "rgba(43,157,106,0.15)";
    c.ctx.fillRect(ax.X(post.lo), ax.Y(ymax), ax.X(post.hi) - ax.X(post.lo), ax.Y(0) - ax.Y(ymax));
    curve(c, ax.X, ax.Y, clip(fp), 0.001, 0.999, GREY, { dash: [5, 4] });
    curve(c, ax.X, ax.Y, clip(fq), 0.001, 0.999, GREEN, { width: 2.4 });
    curve(c, ax.X, ax.Y, clip(fl), 0.001, 0.999, ORANGE, { dash: [6, 4] }); // on top: with a flat prior it equals the posterior
    c.ctx.strokeStyle = RED; c.ctx.lineWidth = 1; c.ctx.setLineDash([2, 3]);
    c.ctx.beginPath(); c.ctx.moveTo(ax.X(theta), ax.Y(0)); c.ctx.lineTo(ax.X(theta), ax.Y(ymax)); c.ctx.stroke(); c.ctx.setLineDash([]);
    legend(c, [[`prior Beta(${fmt(pr.a, 3)}, ${fmt(pr.b, 3)})`, GREY], [`likelihood (normalized), k = ${k} of n = ${n}`, ORANGE], [`posterior Beta(${fmt(post.A, 4)}, ${fmt(post.B, 4)}), shaded 95% CrI`, GREEN], [`true θ = ${theta}`, RED]], true);

    // Sequential updating for all the preset priors on the same data stream
    c = setup(el("cv-seq"));
    const N = stream.length, ns = [];
    for (let m = 1; m <= N; m = m < 10 ? m + 1 : Math.ceil(m * 1.08)) ns.push(m);
    if (ns[ns.length - 1] !== N) ns.push(N);
    const cum = new Int32Array(N + 1);
    for (let i = 0; i < N; i++) cum[i + 1] = cum[i] + stream[i];
    const ax2 = axes(c, 1, Math.max(N, 2), 0, 1, "n observed (log scale)", { logx: true });
    const ps = [...B.PRIORS, ...(el("prior").value === "custom" ? [{ ...pr, label: "Custom" }] : [])];
    ps.forEach((p, i) => {
      const col = PALETTE[i % PALETTE.length];
      const means = ns.map((m) => (p.a + cum[m]) / (p.a + p.b + m));
      if (p.id === el("prior").value || (p.label === "Custom" && el("prior").value === "custom")) {
        const lo = ns.map((m) => B.betaQuantile(0.025, p.a + cum[m], p.b + m - cum[m]));
        const hi = ns.map((m) => B.betaQuantile(0.975, p.a + cum[m], p.b + m - cum[m]));
        line(c, ax2.X, ax2.Y, ns, lo, col, { width: 1, dash: [3, 3] });
        line(c, ax2.X, ax2.Y, ns, hi, col, { width: 1, dash: [3, 3] });
      }
      line(c, ax2.X, ax2.Y, ns, means, col);
    });
    line(c, ax2.X, ax2.Y, ns, ns.map((m) => cum[m] / m), "#1d2330", { width: 1, dash: [1, 2] });
    line(c, ax2.X, ax2.Y, [1, N], [theta, theta], RED, { width: 1, dash: [6, 3] });
    legend(c, [...ps.map((p, i) => [p.label.split(":")[0], PALETTE[i % PALETTE.length]]), ["MLE k/n", "#1d2330"]], true);
  }

  function runBeta() {
    const pr = priorAB(), theta = num("theta", 0, 1, 0.3), n = int("nobs", 0, 100000, 20), seed = int("seed3", 0, 2 ** 31, 3);
    const rand = C.mulberry32(seed), N = Math.max(n, 1000);
    const stream = new Uint8Array(N);
    for (let i = 0; i < N; i++) stream[i] = rand() < theta ? 1 : 0;
    let k = 0;
    for (let i = 0; i < n; i++) k += stream[i];
    beta = { pr, k, n, theta, stream };
    const post = B.posterior(pr.a, pr.b, k, n);
    const wa = n ? B.wald(k, n) : [NaN, NaN], wi = n ? B.wilson(k, n) : [NaN, NaN];
    el("tbl-beta").innerHTML = [
      ["Data", `k = ${k} successes in n = ${n} trials`],
      ["Prior mean a/(a+b)", fmt(post.priorMean, 4)],
      ["MLE (frequentist estimate) k/n", fmt(post.mle, 4)],
      ["Posterior mean (a+k)/(a+b+n)", `${fmt(post.mean, 4)} = ${fmt(post.w, 3)}·prior mean + ${fmt(1 - post.w, 3)}·MLE`],
      ["Posterior mode (MAP)", fmt(post.mode, 4)],
      ["Posterior sd", `${fmt(post.sd, 4)}  (√n·sd = ${fmt(Math.sqrt(n) * post.sd, 4)}, √(θ(1−θ)) = ${fmt(Math.sqrt(theta * (1 - theta)), 4)})`],
      ["95% equal-tailed credible interval", `[${fmt(post.lo, 4)}, ${fmt(post.hi, 4)}]`],
      ["95% Wald / Wilson confidence interval", `[${fmt(wa[0], 4)}, ${fmt(wa[1], 4)}] / [${fmt(wi[0], 4)}, ${fmt(wi[1], 4)}]`],
      ["P(θ > 0.5 | data)", fmt(post.pAbove(0.5), 4)],
      ["Posterior predictive P(next trial succeeds)", fmt(post.predNext, 4)],
    ].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("");
    el("tbl-priors").innerHTML = B.PRIORS.map((p) => {
      const q = B.posterior(p.a, p.b, k, n);
      return `<tr><td>${p.label}</td><td>${fmt(q.priorMean, 3)}</td><td>${fmt(q.mean, 4)}</td><td>[${fmt(q.lo, 3)}, ${fmt(q.hi, 3)}]</td><td>${fmt(q.w, 3)}</td><td>${fmt(q.pAbove(0.5), 3)}</td></tr>`;
    }).join("");
    drawBeta();
  }

  // ======================================================================
  // Part 2c — the Caesar key as a parameter
  // ======================================================================
  const lettersOf = (text) => [...text.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z").map((ch) => ch.charCodeAt(0) - 65);
  const REF = (() => {
    const counts = new Array(26).fill(1), codes = lettersOf(REFERENCE_CORPUS);
    for (const c of codes) counts[c]++;
    return counts.map((x) => x / (codes.length + 26));
  })();
  const shift = (text, k) => text.replace(/[a-z]/gi, (ch) => { const base = ch <= "Z" ? 65 : 97; return String.fromCharCode((((ch.charCodeAt(0) - base + k) % 26) + 26) % 26 + base); });
  const caesarPrior = () => {
    if (el("cz-prior").value === "uniform") return new Array(26).fill(1 / 26);
    // "lazy users": small shifts and 13 (ROT13) are more popular
    const w = range(0, 25).map((k) => (k === 0 ? 0.2 : k === 13 ? 6 : k <= 3 ? 4 : k >= 23 ? 2 : 1));
    const s = w.reduce((a, b) => a + b, 0);
    return w.map((x) => x / s);
  };

  function runCaesar() {
    const codes = lettersOf(el("cz-text").value);
    const slider = el("cz-m");
    slider.max = Math.max(1, codes.length);
    const m = Math.min(parseInt(slider.value, 10) || 1, codes.length);
    el("cz-mval").textContent = `${m} of ${codes.length}`;
    const prior = caesarPrior();
    const post = B.caesarPosterior(codes.slice(0, m), REF, prior);
    const best = post.indexOf(Math.max(...post));
    el("cz-out").innerHTML = codes.length
      ? `MAP key after ${m} letters: <strong>k = ${best}</strong>, P(k = ${best} | first ${m} letters) = <strong>${pct(post[best], 2)}</strong>. Decryption: <code>${shift(el("cz-text").value.slice(0, 80), -best)}${el("cz-text").value.length > 80 ? "…" : ""}</code>`
      : "Enter a ciphertext.";
    const c = setup(el("cv-caesar"));
    const ax = axes(c, -0.5, 25.5, 0, 1, "key k");
    const bw = (ax.X(1) - ax.X(0)) * 0.38;
    for (let k = 0; k < 26; k++) {
      c.ctx.fillStyle = "rgba(138,148,166,0.45)";
      c.ctx.fillRect(ax.X(k) - bw, ax.Y(prior[k]), bw, ax.Y(0) - ax.Y(prior[k]));
      c.ctx.fillStyle = k === best ? GREEN : ACCENT;
      c.ctx.fillRect(ax.X(k), ax.Y(post[k]), bw, ax.Y(0) - ax.Y(post[k]));
    }
    legend(c, [["prior P(k)", GREY], [`posterior P(k | first ${m} letters)`, ACCENT]], true);
    const steps = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30].filter((s) => s <= codes.length);
    el("tbl-caesar").innerHTML = steps.map((s) => {
      const q = B.caesarPosterior(codes.slice(0, s), REF, prior);
      const order = range(0, 25).sort((a, b) => q[b] - q[a]);
      const ent = -q.reduce((acc, p) => acc + (p > 0 ? p * Math.log2(p) : 0), 0);
      return `<tr><td>${s}</td>${order.slice(0, 3).map((k) => `<td>k = ${k}: ${pct(q[k], 1)}</td>`).join("")}<td>${fmt(ent, 3)} bits</td></tr>`;
    }).join("");
  }

  // ======================================================================
  // wiring
  // ======================================================================
  C.SEQUENCES.forEach((s) => el("seq").add(new Option(s.label, s.id)));
  C.MODELS.forEach((m) => el("model").add(new Option(m.label, m.id)));
  C.NS.forEach((n) => el("hist-n").add(new Option(String(n), String(n), false, n === 64)));
  B.PRIORS.forEach((p) => el("prior").add(new Option(p.label, p.id)));
  el("prior").add(new Option("Custom Beta(a, b)", "custom"));

  const onSubmit = (id, fn) => el(id).addEventListener("submit", (e) => { e.preventDefault(); fn(); });
  onSubmit("modes-form", runModes);
  onSubmit("scale-form", runScale);
  onSubmit("diag-form", runDiag);
  onSubmit("beta-form", runBeta);
  el("seq").addEventListener("change", runModes);
  el("model").addEventListener("change", runScale);
  el("hist-n").addEventListener("change", () => scale && drawScale());
  el("prior").addEventListener("change", () => { el("custom-prior").hidden = el("prior").value !== "custom"; runBeta(); });
  el("cz-m").addEventListener("input", runCaesar);
  el("cz-text").addEventListener("input", runCaesar);
  el("cz-prior").addEventListener("change", runCaesar);
  el("cz-text").value = shift("Statistics is the grammar of science. The probability of an event is updated as evidence accumulates.", 7);

  runModes(); runScale(); runDiag(); runBeta(); runCaesar();
  let t = null;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { drawModes(); drawScale(); drawPPV(); drawBeta(); runCaesar(); }, 150); });
})();
