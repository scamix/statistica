// UI for Lab 10: the Poisson process (Exercise 1) and the least-squares parabola and its R² (Exercise 2).
(function () {
  const el = (id) => document.getElementById(id);
  const P = Lab10Pois, Q = Lab10Quad, L9 = Lab9Reg;
  const MUTED = "#5b6475", GRID = "#e2e6ee", ACCENT = "#2b5fd9", ORANGE = "#d98a2b", RED = "#d9482b", GREEN = "#2b9d6a";
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const fx = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : "—");
  const sg = (v, d = 4) => (!Number.isFinite(v) ? "—" : Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(d - 1) : +v.toFixed(d) + "");
  const sgn = (v, d = 4) => (v < 0 ? "− " + sg(-v, d) : "+ " + sg(v, d));
  const ex = (v) => (v === 0 ? "0" : Number.isFinite(v) ? v.toExponential(1) : "—");
  const pv = (p) => (!Number.isFinite(p) ? "—" : p < 1e-4 ? p.toExponential(1) : p.toFixed(4));
  const pcol = (p) => (Number.isFinite(p) && p < 0.05 ? ` style="color:${RED}"` : "");

  // ---------- canvas helpers (same style as Labs 4–9) ----------
  function setup(canvas) {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = "11px sans-serif";
    return { ctx, w, h };
  }
  function niceTicks(lo, hi, k = 5) {
    const span = hi - lo || 1, step0 = span / k, mag = 10 ** Math.floor(Math.log10(step0));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
    const out = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9 * span; t += step) out.push(+t.toFixed(10));
    return out;
  }
  function frame(ctx, w, h, x0, x1, y0, y1, { xl = "", yl = "" } = {}) {
    const L = 48, Rm = 12, T = 12, B = 34;
    const X = (x) => L + ((x - x0) / (x1 - x0)) * (w - L - Rm);
    const Y = (y) => h - B - ((y - y0) / (y1 - y0)) * (h - T - B);
    ctx.strokeStyle = GRID; ctx.fillStyle = MUTED; ctx.lineWidth = 1;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (const t of niceTicks(x0, x1)) { ctx.beginPath(); ctx.moveTo(X(t), T); ctx.lineTo(X(t), h - B); ctx.stroke(); ctx.fillText(sg(t, 3), X(t), h - B + 4); }
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (const t of niceTicks(y0, y1)) { ctx.beginPath(); ctx.moveTo(L, Y(t)); ctx.lineTo(w - Rm, Y(t)); ctx.stroke(); ctx.fillText(sg(t, 3), L - 4, Y(t)); }
    ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(xl, (L + w - Rm) / 2, h - 2);
    ctx.save(); ctx.translate(11, (T + h - B) / 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = "middle"; ctx.fillText(yl, 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(L, T, w - L - Rm, h - T - B); ctx.clip();
    return { X, Y, done: () => ctx.restore() };
  }
  function range(v, pad = 0.08) {
    let lo = Infinity, hi = -Infinity;
    for (const t of v) { if (t < lo) lo = t; if (t > hi) hi = t; }
    if (lo === hi) { lo -= 1; hi += 1; }
    const d = (hi - lo) * pad;
    return [lo - d, hi + d];
  }
  function curve(ctx, M, x0, x1, f, color, dash = [], width = 2, N = 300) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath();
    for (let i = 0; i <= N; i++) { const x = x0 + ((x1 - x0) * i) / N, y = f(x); i ? ctx.lineTo(M.X(x), M.Y(y)) : ctx.moveTo(M.X(x), M.Y(y)); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  function dots(ctx, M, xs, ys, color) {
    const r = xs.length > 500 ? 1.8 : 3.2;
    ctx.fillStyle = color;
    for (let i = 0; i < xs.length; i++) { ctx.beginPath(); ctx.arc(M.X(xs[i]), M.Y(ys[i]), r, 0, 2 * Math.PI); ctx.fill(); }
  }
  function quantile(sorted, q) { return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]; }
  // Density histogram of v on [lo, hi] with B bins, plus the theoretical density pdf.
  function histogram(canvas, v, lo, hi, B, pdf, { xl, yl = "density" } = {}) {
    const { ctx, w, h } = setup(canvas);
    if (!v.length) return;
    const bw = (hi - lo) / B, bins = new Array(B).fill(0);
    for (const x of v) { const k = Math.floor((x - lo) / bw); if (k >= 0 && k < B) bins[k]++; else if (x === hi) bins[B - 1]++; }
    const dens = bins.map((c) => c / (v.length * bw));
    let top = Math.max(...dens);
    for (let i = 0; i <= 200; i++) top = Math.max(top, pdf(lo + ((hi - lo) * i) / 200));
    const M = frame(ctx, w, h, lo, hi, 0, top * 1.1 || 1, { xl, yl });
    ctx.fillStyle = "rgba(43,95,217,0.45)";
    dens.forEach((d, k) => { const x = lo + k * bw; ctx.fillRect(M.X(x), M.Y(d), Math.max(1, M.X(x + bw) - M.X(x) - 1), M.Y(0) - M.Y(d)); });
    curve(ctx, M, lo, hi, pdf, RED);
    M.done();
  }
  function intIn(id, lo, hi, def) { const v = parseInt(el(id).value, 10); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : def; }
  function numIn(id, lo, hi, def) { const v = parseFloat(el(id).value); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : def; }

  // =============================================================================================
  // Exercise 1 — the Poisson process
  // =============================================================================================
  let pp = null;

  function runPP() {
    const method = el("pp-method").value;
    el("pp-dt-wrap").hidden = method !== "grid";
    const lambda = numIn("pp-lambda", 0.01, 1000, 2), T = numIn("pp-T", 0.1, 1e6, 10);
    const M = intIn("pp-M", 10, 200000, 2000), K = intIn("pp-K", 1, 50, 5), t = numIn("pp-t", 0, T, Math.min(3, T));
    const seed = intIn("pp-seed", 0, 2 ** 31, 2026);
    let dt = numIn("pp-dt", 1e-6, T, 0.001), info = "";
    if (method === "grid") {
      if (lambda * dt >= 1) { dt = 0.5 / lambda; info += `λΔ must be below 1: Δ raised to ${sg(dt)}. `; }
      const budget = 4e7;
      if ((T / dt) * M > budget) { dt = (T * M) / budget; info += `Δ raised to ${sg(dt)} to keep the work under ${budget / 1e6}·10⁶ slots. `; }
    }
    const expectedArrivals = lambda * T * M;
    if (expectedArrivals > 5e6) { el("pp-info").innerHTML = `<span class="warn">λ·T·M = ${sg(expectedArrivals)} arrivals is too many for the browser: lower T or M.</span>`; return; }
    const res = P.simulate({ lambda, T, M, K, t, method, dt, seed });
    pp = { lambda, T, M, K, t, method, dt, res };
    if (method === "grid") info += `${sg(Math.round(T / dt))} slots per path, p = λΔ = ${sg(lambda * dt)}. `;
    if (res.missingK) info += `<span class="warn">${res.missingK} of ${M} paths had fewer than K = ${K} arrivals in [0, T] and are left out of the S<sub>k</sub> and T<sub>i</sub> statistics: raise T (λT = ${sg(lambda * T)} should be well above K).</span>`;
    el("pp-info").innerHTML = info;
    const ks = el("pp-k"), prev = +ks.value || Math.min(3, K);
    ks.innerHTML = Array.from({ length: K }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
    ks.value = Math.min(prev, K);
    renderPPTable();
    drawPP();
  }

  function renderPPTable() {
    const { lambda, t, T, K, res } = pp, l = lambda, rows = [];
    const row = (name, law, n, m, mt, v, vt, test, p) =>
      rows.push(`<tr><td>${name}</td><td>${law}</td><td>${n}</td><td>${sg(m)}</td><td>${sg(mt)}</td><td>${sg(v)}</td><td>${sg(vt)}</td><td>${test}</td><td${pcol(p)}>${pv(p)}</td></tr>`);
    if (res.gaps.length > 1) {
      const g = P.meanVar(res.gaps), k = P.ks(res.gaps, (x) => P.expCDF(x, l));
      row("T<sub>1</sub>…T<sub>K</sub> pooled", `Exp(${sg(l)})`, res.gaps.length, g.mean, 1 / l, g.var, 1 / (l * l), `D = ${fx(k.D, 4)}`, k.p);
      const T1 = res.S[1], g1 = P.meanVar(T1), k1 = P.ks(T1, (x) => P.expCDF(x, l));
      row("T<sub>1</sub> alone", `Exp(${sg(l)})`, T1.length, g1.mean, 1 / l, g1.var, 1 / (l * l), `D = ${fx(k1.D, 4)}`, k1.p);
      if (K >= 2) {
        const a = [], b = [];
        for (let i = 0; i < res.S[1].length; i++) { a.push(res.S[1][i]); b.push(res.S[2][i] - res.S[1][i]); }
        const r = L9.moments(a, b).r, z = r * Math.sqrt(a.length), p = 2 * (1 - normCDF(Math.abs(z)));
        rows.push(`<tr><td>corr(T<sub>1</sub>, T<sub>2</sub>)</td><td>independent</td><td>${a.length}</td><td colspan="4">r = ${fx(r, 4)} (0 ± ${fx(1 / Math.sqrt(a.length), 4)})</td><td>z = ${fx(z, 2)}</td><td${pcol(p)}>${pv(p)}</td></tr>`);
      }
    }
    for (let k = 2; k <= K; k++) {
      const s = res.S[k];
      if (s.length < 2) continue;
      const m = P.meanVar(s), kk = P.ks(s, (x) => P.erlangCDF(x, k, l));
      row(`S<sub>${k}</sub>`, `Erlang(${k}, ${sg(l)})`, s.length, m.mean, k / l, m.var, k / (l * l), `D = ${fx(kk.D, 4)}`, kk.p);
    }
    for (const [name, arr, tt] of [[`N(t), t = ${sg(t)}`, res.Nt, t], [`N(T), T = ${sg(T)}`, res.NT, T]]) {
      const v = Array.from(arr), m = P.meanVar(v), c = P.chi2Poisson(v, l * tt);
      row(name, `Poisson(${sg(l * tt)})`, v.length, m.mean, l * tt, m.var, l * tt, `χ² = ${fx(c.X2, 2)} (${c.df} df)`, c.p);
    }
    if (res.u.length > 1) {
      const m = P.meanVar(res.u), k = P.ks(res.u, (x) => Math.min(1, Math.max(0, x)));
      row("S<sub>i</sub>/T, all arrivals", "U(0, 1)", res.u.length, m.mean, 0.5, m.var, 1 / 12, `D = ${fx(k.D, 4)}`, k.p);
    }
    el("tbl-pp").innerHTML = rows.join("");
  }
  function normCDF(z) { return 0.5 * (1 + Lab7Chi.gammaP(0.5, (z * z) / 2) * Math.sign(z)); }

  function drawPP() {
    if (!pp) return;
    const { lambda: l, T, t, res } = pp;
    // sample paths
    {
      const { ctx, w, h } = setup(el("cv-paths"));
      const top = Math.max(1, ...res.examples.map((s) => s.length)) * 1.08;
      const M = frame(ctx, w, h, 0, T, 0, top, { xl: "time t", yl: "N(t)" });
      const cols = [ACCENT, ORANGE, GREEN, RED, "#7a4fd1", "#1d2330"];
      res.examples.forEach((s, j) => {
        ctx.strokeStyle = cols[j % cols.length]; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(M.X(0), M.Y(0));
        s.forEach((x, i) => { ctx.lineTo(M.X(x), M.Y(i)); ctx.lineTo(M.X(x), M.Y(i + 1)); });
        ctx.lineTo(M.X(T), M.Y(s.length)); ctx.stroke();
      });
      curve(ctx, M, 0, T, (x) => l * x, MUTED, [5, 4], 1.5, 2);
      ctx.strokeStyle = "rgba(217,72,43,0.5)"; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(M.X(t), M.Y(0)); ctx.lineTo(M.X(t), M.Y(top)); ctx.stroke(); ctx.setLineDash([]);
      M.done();
    }
    // counts N(t)
    {
      const { ctx, w, h } = setup(el("cv-count"));
      const v = res.Nt, mu = l * t, c = P.chi2Poisson(Array.from(v), mu);
      const maxN = Math.max(c.obs.length - 1, Math.ceil(mu + 4 * Math.sqrt(mu) + 2));
      let top = 0;
      const freq = [];
      for (let n = 0; n <= maxN; n++) { const f = (c.obs[n] || 0) / v.length; freq.push(f); top = Math.max(top, f, P.poisPMF(n, mu)); }
      const M = frame(ctx, w, h, -0.7, maxN + 0.7, 0, top * 1.12 || 1, { xl: "n", yl: "P(N(t) = n)" });
      const bw = Math.max(1, M.X(0.8) - M.X(0));
      ctx.fillStyle = "rgba(43,95,217,0.45)";
      freq.forEach((f, n) => ctx.fillRect(M.X(n) - bw / 2, M.Y(f), bw, M.Y(0) - M.Y(f)));
      ctx.fillStyle = RED;
      for (let n = 0; n <= maxN; n++) { ctx.beginPath(); ctx.arc(M.X(n), M.Y(P.poisPMF(n, mu)), 3.5, 0, 2 * Math.PI); ctx.fill(); }
      M.done();
      el("count-legend").innerHTML = `Bars: observed frequency over ${v.length} paths. <span style="color:${RED}">●</span> e<sup>−λt</sup>(λt)<sup>n</sup>/n! with λt = ${sg(mu)}. χ² = ${fx(c.X2, 2)} on ${c.df} df, p = ${pv(c.p)}.`;
    }
    // interarrival histogram + ECDF
    const gs = res.gaps;
    if (gs.length) {
      const sorted = Float64Array.from(gs).sort(), hi = Math.max(quantile(sorted, 0.995), 4 / l);
      histogram(el("cv-gaps"), gs, 0, hi, 40, (x) => P.expPDF(x, l), { xl: "interarrival time" });
      const m = P.meanVar(gs);
      el("gaps-legend").innerHTML = `${gs.length} gaps. Mean ${sg(m.mean)} (1/λ = ${sg(1 / l)}), sd ${sg(Math.sqrt(m.var))} (1/λ = ${sg(1 / l)}), coefficient of variation ${fx(Math.sqrt(m.var) / m.mean, 3)} (theory 1).`;
      const k = P.ks(gs, (x) => P.expCDF(x, l));
      const { ctx, w, h } = setup(el("cv-ecdf"));
      const M = frame(ctx, w, h, 0, hi, 0, 1.02, { xl: "t", yl: "P(T ≤ t)" });
      const n = k.sorted.length, step = Math.max(1, Math.floor(n / 2000));
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M.X(0), M.Y(0));
      for (let i = 0; i < n; i += step) { ctx.lineTo(M.X(k.sorted[i]), M.Y(i / n)); ctx.lineTo(M.X(k.sorted[i]), M.Y((i + 1) / n)); }
      ctx.lineTo(M.X(hi), M.Y(1)); ctx.stroke();
      curve(ctx, M, 0, hi, (x) => P.expCDF(x, l), RED, [6, 4]);
      // where D is attained
      let best = 0, at = 0, Fe = 0;
      for (let i = 0; i < n; i++) { const F = P.expCDF(k.sorted[i], l); for (const e of [i / n, (i + 1) / n]) if (Math.abs(e - F) > best) { best = Math.abs(e - F); at = k.sorted[i]; Fe = e; } }
      ctx.strokeStyle = GREEN; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(M.X(at), M.Y(Fe)); ctx.lineTo(M.X(at), M.Y(P.expCDF(at, l))); ctx.stroke();
      M.done();
      el("ecdf-legend").innerHTML = `<span style="color:${ACCENT}">━ empirical F<sub>n</sub></span> &nbsp; <span style="color:${RED}">╍ 1 − e<sup>−λt</sup></span> &nbsp; <span style="color:${GREEN}">┃ D = ${fx(k.D, 4)}</span> at t = ${sg(at)}; KS p = ${pv(k.p)}. The two curves are hard to tell apart: D shrinks like 1/√n.`;
    }
    drawArr();
    drawMem();
    // uniformity
    histogram(el("cv-unif"), res.u, 0, 1, 20, () => 1, { xl: "S_i / T" });
    const ku = P.ks(res.u, (x) => x);
    el("unif-legend").innerHTML = `${res.u.length} arrival times from all paths. KS against U(0, 1): D = ${fx(ku.D, 4)}, p = ${pv(ku.p)}. The arrivals fall "completely at random" in [0, T].`;
  }
  function drawArr() {
    if (!pp) return;
    const { lambda: l, res } = pp, k = +el("pp-k").value || 1, s = res.S[k];
    if (!s || !s.length) return;
    const sorted = Float64Array.from(s).sort(), hi = Math.max(quantile(sorted, 0.998), (k + 4 * Math.sqrt(k)) / l);
    histogram(el("cv-arr"), s, 0, hi, 40, (x) => P.erlangPDF(x, k, l), { xl: `arrival time S_${k}` });
    const m = P.meanVar(s), kk = P.ks(s, (x) => P.erlangCDF(x, k, l));
    el("arr-legend").innerHTML = `<span style="color:${RED}">━ λ<sup>k</sup>t<sup>k−1</sup>e<sup>−λt</sup>/(k−1)!</span>. Mean ${sg(m.mean)} (k/λ = ${sg(k / l)}), variance ${sg(m.var)} (k/λ² = ${sg(k / (l * l))}). KS D = ${fx(kk.D, 4)}, p = ${pv(kk.p)}.` +
      (k === 1 ? " For k = 1 this is the exponential law of T<sub>1</sub>." : "");
  }
  function drawMem() {
    if (!pp) return;
    const { lambda: l, res } = pp, s = numIn("pp-s", 0, 1e6, 0.5), ex_ = P.excess(res.gaps, s);
    if (ex_.length < 5) { setup(el("cv-mem")); el("mem-legend").innerHTML = `Too few gaps longer than s = ${sg(s)}: lower s.`; return; }
    const sorted = Float64Array.from(ex_).sort(), hi = Math.max(quantile(sorted, 0.995), 4 / l);
    histogram(el("cv-mem"), ex_, 0, hi, 30, (x) => P.expPDF(x, l), { xl: "T − s, given T > s" });
    const m = P.meanVar(ex_), k = P.ks(ex_, (x) => P.expCDF(x, l));
    el("mem-legend").innerHTML = `${ex_.length} of ${res.gaps.length} gaps exceed s = ${sg(s)} (expected fraction e<sup>−λs</sup> = ${fx(Math.exp(-l * s), 4)}, observed ${fx(ex_.length / res.gaps.length, 4)}). ` +
      `The excess has mean ${sg(m.mean)} (1/λ = ${sg(1 / l)}) and again follows Exp(λ): KS p = ${pv(k.p)}.`;
  }

  // =============================================================================================
  // Exercise 2 — the parabola
  // =============================================================================================
  let current = null, csv = null;
  const datasetById = (id) => Q.DATASETS.find((d) => d.id === id);

  function fillColumnSelects() {
    const isNum = L9.numericColumns(csv);
    let firstNum = isNum.indexOf(true); if (firstNum < 0) firstNum = 0;
    let secondNum = isNum.indexOf(true, firstNum + 1); if (secondNum < 0) secondNum = Math.min(firstNum + 1, csv.columns.length - 1);
    for (const [id, def] of [["csv-x", firstNum], ["csv-y", secondNum]]) {
      const s = el(id), prev = s.value;
      const opts = csv.columns.map((c, i) => `<option value="${i}">${esc(c)}${isNum[i] ? "" : " (not numeric)"}</option>`).join("");
      if (s.innerHTML !== opts) s.innerHTML = opts;
      s.value = prev !== "" && prev < csv.columns.length ? prev : def;
    }
  }
  function loadData(ds) {
    if (ds.custom) {
      csv = L9.parseCSV(el("csv").value, el("csv-header").checked);
      if (!csv.columns.length) return { xs: [], ys: [], names: ["X", "Y"], dropped: 0 };
      fillColumnSelects();
      const ix = +el("csv-x").value, iy = +el("csv-y").value, xs = [], ys = [];
      for (const r of csv.rows) {
        const x = L9.num(r[ix], csv.delim), y = L9.num(r[iy], csv.delim);
        if (Number.isFinite(x) && Number.isFinite(y)) { xs.push(x); ys.push(y); }
      }
      return { xs, ys, names: [csv.columns[ix], csv.columns[iy]], dropped: csv.rows.length - xs.length };
    }
    const [xs, ys] = ds.make({ n: intIn("sim-n", 3, 100000, 300), seed: intIn("sim-seed", 0, 2 ** 31, 42), rho: numIn("sim-rho", -1, 1, 0.6) });
    return { xs, ys, names: [ds.xName, ds.yName], dropped: 0 };
  }

  function run() {
    const ds = datasetById(el("dataset").value);
    el("sim-controls").hidden = !ds.simulated;
    el("rho-wrap").hidden = !ds.hasRho;
    el("csv-controls").hidden = !ds.custom;
    const { xs, ys, names, dropped } = loadData(ds);
    el("ds-source").textContent = ds.custom
      ? `${xs.length} complete numeric pairs` + (dropped ? `; ${dropped} rows skipped (missing or non-numeric values).` : ".")
      : ds.source;
    if (xs.length < 3) { el("verify").innerHTML = "<p>At least 3 numeric pairs are needed.</p>"; return; }
    const f = Q.fitParabola(xs, ys);
    current = { ds, xs, ys, f, names };
    renderData();
    renderSteps();
    renderVerify();
    drawScatter(); drawResid();
  }

  function renderData() {
    const { xs, ys, f, names } = current, lin = f.lin, show = Math.min(xs.length, 10);
    let h = `<thead><tr><th>i</th><th>x<sub>i</sub> (${esc(names[0])})</th><th>y<sub>i</sub> (${esc(names[1])})</th><th>x<sub>i</sub>²</th><th>ŷ<sub>i</sub> line</th><th>e<sub>i</sub> line</th>` +
      (f.ok ? `<th>ŷ<sub>i</sub> parabola</th><th>e<sub>i</sub> parabola</th>` : "") + `</tr></thead><tbody>`;
    for (let i = 0; i < show; i++) {
      const yl = lin.a + lin.b * xs[i];
      h += `<tr><td>${i + 1}</td><td>${sg(xs[i])}</td><td>${sg(ys[i])}</td><td>${sg(xs[i] * xs[i])}</td><td>${sg(yl)}</td><td>${sg(ys[i] - yl)}</td>` +
        (f.ok ? `<td>${sg(f.yhat[i])}</td><td>${sg(f.e[i])}</td>` : "") + `</tr>`;
    }
    if (xs.length > show) h += `<tr><td colspan="8" class="note">… ${xs.length - show} more rows</td></tr>`;
    el("tbl-data").innerHTML = h + "</tbody>";
  }

  function renderSteps() {
    const { f } = current, R = f.raw, lin = f.lin;
    if (!f.ok) {
      el("steps").innerHTML = `Only ${f.distinct} distinct x value${f.distinct === 1 ? "" : "s"}: the matrix XᵀX is singular and the parabola is not determined (§5.2).<br>` +
        `Every best parabola has the fitted values of the line ŷ = ${sg(lin.a)} ${sgn(lin.b)}x, so R²<sub>par</sub> = r² = ${fx(lin.R2, 6)}.`;
      return;
    }
    el("steps").innerHTML = [
      `n = ${f.n}&nbsp;&nbsp;&nbsp;Σx = ${sg(R.x1)}&nbsp;&nbsp;&nbsp;Σx² = ${sg(R.x2)}&nbsp;&nbsp;&nbsp;Σx³ = ${sg(R.x3)}&nbsp;&nbsp;&nbsp;Σx⁴ = ${sg(R.x4)}&nbsp;&nbsp;&nbsp;Σy = ${sg(R.y)}&nbsp;&nbsp;&nbsp;Σxy = ${sg(R.xy)}&nbsp;&nbsp;&nbsp;Σx²y = ${sg(R.x2y)}`,
      `Normal equations:&nbsp;&nbsp;${f.n}·a ${sgn(R.x1)}·b ${sgn(R.x2)}·c = ${sg(R.y)};&nbsp;&nbsp;&nbsp;${sg(R.x1)}·a ${sgn(R.x2)}·b ${sgn(R.x3)}·c = ${sg(R.xy)};&nbsp;&nbsp;&nbsp;${sg(R.x2)}·a ${sgn(R.x3)}·b ${sgn(R.x4)}·c = ${sg(R.x2y)}`,
      `<strong style="color:${ORANGE}">parabola: ŷ = ${sg(f.a)} ${sgn(f.b)}·x ${sgn(f.c)}·x²</strong>&nbsp;&nbsp;&nbsp;(vertex at x = −b/(2c) = ${sg(f.vertex)})`,
      `<strong style="color:${ACCENT}">line (Lab 9): ŷ = ${sg(lin.a)} ${sgn(lin.b)}·x</strong>`,
      `Check of the normal equations at the solution: Σe<sub>i</sub> = ${ex(f.normal.se)},&nbsp;&nbsp;Σx<sub>i</sub>e<sub>i</sub> = ${ex(f.normal.sxe)},&nbsp;&nbsp;Σx<sub>i</sub>²e<sub>i</sub> = ${ex(f.normal.sx2e)}&nbsp;&nbsp;(all 0 up to rounding)`,
      `SST = ${sg(f.SST)}&nbsp;&nbsp;&nbsp;line: SSE = ${sg(lin.SSE)}, r² = 1 − SSE/SST = ${fx(lin.R2, 6)}&nbsp;&nbsp;&nbsp;parabola: SSE = ${sg(f.SSE)}, SSR = ${sg(f.SSR)} (Σ(ŷ − ȳ)² = ${sg(f.SSR_check)}), <strong>R² = ${fx(f.R2, 6)}</strong>`,
    ].join("<br>");
  }

  function renderVerify() {
    const { xs, ys, f } = current;
    if (!f.ok) { el("verify").innerHTML = `<p>R²<sub>par</sub> = r² = ${fx(f.lin.R2, 6)}: with two distinct x values the parabola adds nothing (§6.4).</p>`; return; }
    const rev = Q.fitParabola(ys, xs), gap = f.R2 - f.R2lin, gapF = (f.r2 - f.r * f.r12) ** 2 / (1 - f.r12 * f.r12);
    el("verify").innerHTML = `<div class="grid2"><table class="stats"><tbody>
      <tr><th>R²<sub>par</sub> = 1 − SSE/SST</th><td><strong>${fx(f.R2, 8)}</strong></td></tr>
      <tr><th>r(y, ŷ)² (§6.2)</th><td>${fx(f.ryyhat ** 2, 8)} &nbsp; ${Math.abs(f.ryyhat ** 2 - f.R2) < 1e-9 ? "✓" : "✗"}</td></tr>
      <tr><th>(r₁² + r₂² − 2r₁r₂r₁₂)/(1 − r₁₂²) (§6.3)</th><td>${fx(f.formula, 8)} &nbsp; ${Math.abs(f.formula - f.R2) < 1e-7 ? "✓" : "✗"}</td></tr>
      <tr><th>r₁ = r(y, x), r² = r₁²</th><td>${fx(f.r, 6)}, &nbsp;<strong>${fx(f.R2lin, 8)}</strong></td></tr>
      <tr><th>r₂ = r(y, x²), r₁₂ = r(x, x²)</th><td>${fx(f.r2, 6)}, &nbsp;${fx(f.r12, 6)}</td></tr>
      <tr><th>R²<sub>par</sub> − r²</th><td>${sg(gap, 6)} (≥ 0)</td></tr>
      <tr><th>(r₂ − r₁r₁₂)²/(1 − r₁₂²)</th><td>${sg(gapF, 6)} &nbsp; ${Math.abs(gap - gapF) < 1e-7 ? "✓" : "✗"}</td></tr>
      <tr><th>partial r<sub>y x²·x</sub>; (1 − r²)·partial²</th><td>${fx(f.partial, 6)}; &nbsp;${sg((1 - f.R2lin) * f.partial ** 2, 6)}</td></tr>
    </tbody></table>
    <table class="stats"><tbody>
      <tr><th>ĉ (0 ⇔ R² = r²)</th><td>${sg(f.c, 6)}</td></tr>
      <tr><th>F = (n − 3)(R² − r²)/(1 − R²)</th><td>${fx(f.F, 3)} on (1, ${f.df}) df, &nbsp;p = <span${f.pF < 0.05 ? ` style="color:${RED}"` : ""}>${pv(f.pF)}</span> ${f.pF < 0.05 ? "→ the curvature is significant" : "→ compatible with c = 0"}</td></tr>
      <tr><th>adjusted R̄², line / parabola</th><td>${fx(f.R2adjLin, 6)} / ${fx(f.R2adj, 6)} ${f.R2adj > f.R2adjLin ? "(parabola better)" : "(the extra term does not pay for itself)"}</td></tr>
      <tr><th>R = r(y, ŷ) (no sign)</th><td>${fx(f.ryyhat, 6)} &nbsp; vs r = ${fx(f.r, 6)}</td></tr>
      <tr><th>reverse fit x = a' + b'y + c'y²</th><td>${rev.ok ? `R² = ${fx(rev.R2, 6)}` : "undetermined"} (the line x on y has R² = r² = ${fx(f.R2lin, 6)} in both directions; the parabola does not)</td></tr>
      <tr><th>r(x − x̄, (x − x̄)²)</th><td>${symmetricNote(xs, ys, f)}</td></tr>
    </tbody></table></div>`;
  }

  // For a design symmetric about x̄, (x − x̄) and (x − x̄)² are uncorrelated and R² splits into two squared correlations.
  function symmetricNote(xs, ys, f) {
    const u = xs.map((x) => x - f.lin.mx), u2 = u.map((v) => v * v), r = Q.corr(u, u2);
    if (!(Math.abs(r) < 1e-9)) return `${fx(r, 6)} (not 0: the design is not symmetric about x̄)`;
    const rq = Q.corr(u2, ys), sum = f.r * f.r + rq * rq;
    return `0 → symmetric design: r(y, x)² + r(y, (x − x̄)²)² = ${fx(f.r * f.r, 6)} + ${fx(rq * rq, 6)} = ${fx(sum, 8)} ${Math.abs(sum - f.R2) < 1e-9 ? "= R² ✓" : "✗"}`;
  }

  function drawScatter() {
    const { xs, ys, f, names } = current;
    const { ctx, w, h } = setup(el("cv-scatter"));
    const [x0, x1] = range(xs), [y0, y1] = range(ys);
    const M = frame(ctx, w, h, x0, x1, y0, y1, { xl: names[0], yl: names[1] });
    dots(ctx, M, xs, ys, "rgba(29,35,48,0.5)");
    curve(ctx, M, x0, x1, (x) => f.lin.a + f.lin.b * x, ACCENT, [6, 4], 2, 2);
    if (f.ok) curve(ctx, M, x0, x1, (x) => f.a + f.b * x + f.c * x * x, ORANGE);
    M.done();
    el("scatter-legend").innerHTML = `<span style="color:${ACCENT}">╍ line, r² = ${fx(f.R2lin, 4)}</span> &nbsp;&nbsp; ` +
      (f.ok ? `<span style="color:${ORANGE}">━ parabola, R² = ${fx(f.R2, 4)}</span>` : "parabola undetermined (fewer than 3 distinct x)");
  }
  function drawResid() {
    const { xs, ys, f } = current;
    const { ctx, w, h } = setup(el("cv-resid"));
    const eLin = xs.map((x, i) => ys[i] - f.lin.a - f.lin.b * x), all = f.ok ? [...eLin, ...f.e] : eLin;
    const [x0, x1] = range(xs), lim = Math.max(...all.map(Math.abs)) * 1.1 || 1;
    const M = frame(ctx, w, h, x0, x1, -lim, lim, { xl: current.names[0], yl: "residual" });
    curve(ctx, M, x0, x1, () => 0, MUTED, [], 1, 2);
    dots(ctx, M, xs, eLin, "rgba(43,95,217,0.55)");
    if (f.ok) {
      dots(ctx, M, xs, f.e, "rgba(217,138,43,0.6)");
      // The line's residuals follow the parabola minus the line: ĉ (x² − fitted line of x² on x) up to noise.
      curve(ctx, M, x0, x1, (x) => f.a + f.b * x + f.c * x * x - f.lin.a - f.lin.b * x, ACCENT, [3, 3], 1.5);
    }
    M.done();
    el("resid-legend").innerHTML = `<span style="color:${ACCENT}">● residuals of the line</span> &nbsp; <span style="color:${ORANGE}">● residuals of the parabola</span>. ` +
      (f.ok ? `Dotted: parabola − line, the systematic part left in the line's residuals. A visible arch means ĉ is far from 0; then R²<sub>par</sub> &gt; r² by a lot.` : "");
  }

  function summaryTable() {
    const rows = [];
    for (const ds of Q.DATASETS) {
      if (ds.custom) continue;
      const [xs, ys] = ds.make({ n: 300, seed: 42, rho: 0.6 }), f = Q.fitParabola(xs, ys);
      if (!f.ok) {
        rows.push(`<tr><td>${esc(ds.label)}</td><td>${f.n}</td><td>undetermined (${f.distinct} distinct x)</td><td>${fx(f.lin.R2, 5)}</td><td>${fx(f.lin.R2, 5)}</td><td>${fx(f.lin.R2, 5)}</td><td>0</td><td>±1</td><td>—</td><td>—</td><td>—</td></tr>`);
        continue;
      }
      rows.push(`<tr><td>${esc(ds.label)}</td><td>${f.n}</td><td>${sg(f.a)} ${sgn(f.b)}x ${sgn(f.c)}x²</td><td>${fx(f.R2lin, 5)}</td><td><strong>${fx(f.R2, 5)}</strong></td><td>${fx(f.ryyhat ** 2, 5)}</td>` +
        `<td>${sg(f.R2 - f.R2lin, 4)}</td><td>${fx(f.r12, 3)}</td><td>${fx(f.partial, 4)}</td><td>${fx(f.F, 2)} (<span${pcol(f.pF)}>${pv(f.pF)}</span>)</td><td>${fx(f.R2adjLin, 4)} / ${fx(f.R2adj, 4)}</td></tr>`);
    }
    el("tbl-summary").innerHTML = rows.join("");
  }

  let sweepCache = null;
  function runSweep() {
    const [lo, hi] = el("sw-int").value.split(",").map(Number);
    const sigma = numIn("sw-sigma", 0, 100, 0.1), n = intIn("sw-n", 4, 5000, 50);
    const gmax = hi > 5 ? 0.3 : lo < 0 ? 3 : hi > 1 ? 1.5 : 3;
    sweepCache = { ...Q.sweep({ lo, hi, n, sigma, gmax, seed: 11 }), lo, hi, gmax };
    drawSweep();
    const s = sweepCache, worst = s.pts.reduce((m, p) => (p.R2 - p.R2lin > m.R2 - m.R2lin ? p : m), s.pts[0]);
    el("sweep-out").innerHTML = `<table class="stats"><tbody>
      <tr><th>design</th><td>${n} evenly spaced points on [${lo}, ${hi}]</td></tr>
      <tr><th>r(x, x²)</th><td>${fx(s.r12, 4)}</td></tr>
      <tr><th>largest gap R²<sub>par</sub> − r²</th><td>${fx(worst.R2 - worst.R2lin, 4)} at γ = ${sg(worst.g, 3)} (r² = ${fx(worst.R2lin, 4)}, R²<sub>par</sub> = ${fx(worst.R2, 4)})</td></tr>
      <tr><th>at γ = 0</th><td>r² = ${fx(s.pts[(s.pts.length - 1) / 2].R2lin, 4)}, R²<sub>par</sub> = ${fx(s.pts[(s.pts.length - 1) / 2].R2, 4)} (equal up to noise)</td></tr>
    </tbody></table>`;
  }
  function drawSweep() {
    if (!sweepCache) return;
    const { pts, gmax } = sweepCache, { ctx, w, h } = setup(el("cv-sweep"));
    const M = frame(ctx, w, h, -gmax, gmax, 0, 1.03, { xl: "curvature γ in y = x + γx² + σε", yl: "R²" });
    ctx.fillStyle = "rgba(217,138,43,0.15)"; ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(M.X(p.g), M.Y(p.R2)) : ctx.moveTo(M.X(p.g), M.Y(p.R2))));
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(M.X(pts[i].g), M.Y(pts[i].R2lin));
    ctx.fill();
    for (const [key, col, dash] of [["R2lin", ACCENT, [6, 4]], ["R2", ORANGE, []]]) {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(dash); ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(M.X(p.g), M.Y(p[key])) : ctx.moveTo(M.X(p.g), M.Y(p[key]))));
      ctx.stroke(); ctx.setLineDash([]);
    }
    M.done();
    ctx.fillStyle = ACCENT; ctx.textAlign = "left"; ctx.fillText("╍ r² (line)", 56, 22);
    ctx.fillStyle = ORANGE; ctx.fillText("━ R² (parabola)", 56, 36);
  }

  function runNull() {
    const n = intIn("ng-n", 5, 5000, 30), M = intIn("ng-m", 100, 50000, 3000);
    const { gains, ratios, rej } = Q.nullGain({ n, M, seed: 2026 });
    let mg = 0, mr = 0, pos = 0;
    for (let i = 0; i < M; i++) { mg += gains[i]; mr += ratios[i]; if (gains[i] >= 0) pos++; }
    mg /= M; mr /= M;
    el("null-out").innerHTML = `<table class="stats"><tbody>
      <tr><th>replications with R²<sub>par</sub> ≥ r²</th><td>${pos} / ${M} (always: the parabola contains the line)</td></tr>
      <tr><th>mean of R²<sub>par</sub> − r²</th><td>${sg(mg, 4)}</td></tr>
      <tr><th>mean of (R²<sub>par</sub> − r²)/(1 − r²)</th><td>${fx(mr, 5)} (theory: 1/(n − 2) = ${fx(1 / (n - 2), 5)})</td></tr>
      <tr><th>F test rejects c = 0 at 5%</th><td>${(100 * rej).toFixed(2)}% (≈ 5%)</td></tr>
    </tbody></table>`;
  }

  // ---------- wiring ----------
  el("pp-form").addEventListener("submit", (e) => { e.preventDefault(); runPP(); });
  el("pp-method").addEventListener("change", runPP);
  el("pp-k").addEventListener("change", drawArr);
  el("pp-s").addEventListener("change", drawMem);

  el("dataset").innerHTML = Q.DATASETS.map((d) => `<option value="${d.id}">${esc(d.label)}</option>`).join("");
  el("csv").value = L9.SAMPLE_CSV;
  el("controls").addEventListener("submit", (e) => { e.preventDefault(); run(); });
  for (const id of ["dataset", "csv-x", "csv-y", "csv-header"]) el(id).addEventListener("change", () => { if (id === "csv-header") { el("csv-x").value = ""; el("csv-y").value = ""; } run(); });
  el("csv-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then((text) => { el("csv").value = text; el("csv-x").innerHTML = ""; el("csv-y").innerHTML = ""; el("dataset").value = "custom"; run(); });
  });
  el("sweep-form").addEventListener("submit", (e) => { e.preventDefault(); runSweep(); });
  el("sw-int").addEventListener("change", runSweep);
  el("null-form").addEventListener("submit", (e) => { e.preventDefault(); runNull(); });
  window.addEventListener("resize", () => { drawPP(); if (current) { drawScatter(); drawResid(); } drawSweep(); });

  runPP();
  el("dataset").value = "ansII";
  run();
  summaryTable();
  runSweep();
  runNull();
})();
