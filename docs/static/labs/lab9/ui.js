// UI for Lab 9: correlation, the two regression lines, and independence ⇒ uncorrelation.
(function () {
  const el = (id) => document.getElementById(id);
  const R = Lab9Reg;
  const MUTED = "#5b6475", GRID = "#e2e6ee", ACCENT = "#2b5fd9", ORANGE = "#d98a2b", RED = "#d9482b", GREEN = "#2b9d6a";
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const fx = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : "—");
  const sg = (v, d = 4) => (!Number.isFinite(v) ? "—" : Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(d - 1) : +v.toFixed(d) + "");
  const sgn = (v, d = 4) => (v < 0 ? "− " + sg(-v, d) : "+ " + sg(v, d));
  const ex = (v) => (v === 0 ? "0" : v.toExponential(1));

  // ---------- canvas helpers (same style as Labs 4–8) ----------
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
  // Axes frame; returns mapping functions.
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
  // Draw the line through (x, y) points given as a function, x(t) and y(t) parametrised over a wide range.
  function line(ctx, M, p, q, color, dash = []) {
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(M.X(p[0]), M.Y(p[1])); ctx.lineTo(M.X(q[0]), M.Y(q[1])); ctx.stroke(); ctx.setLineDash([]);
  }
  function dots(ctx, M, xs, ys, color = "rgba(43,95,217,0.55)") {
    const r = xs.length > 500 ? 1.8 : 3.2;
    ctx.fillStyle = color;
    for (let i = 0; i < xs.length; i++) { ctx.beginPath(); ctx.arc(M.X(xs[i]), M.Y(ys[i]), r, 0, 2 * Math.PI); ctx.fill(); }
  }

  // ---------- state ----------
  let current = null; // { ds, xs, ys, f, names }
  let csv = null;

  function datasetById(id) { return R.DATASETS.find((d) => d.id === id); }
  function intIn(id, lo, hi, def) { const v = parseInt(el(id).value, 10); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : def; }
  function numIn(id, lo, hi, def) { const v = parseFloat(el(id).value); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : def; }

  function fillColumnSelects() {
    const isNum = R.numericColumns(csv);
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
      csv = R.parseCSV(el("csv").value, el("csv-header").checked);
      if (!csv.columns.length) return { xs: [], ys: [], names: ["X", "Y"], dropped: 0 };
      fillColumnSelects();
      const ix = +el("csv-x").value, iy = +el("csv-y").value;
      const xs = [], ys = [];
      for (const r of csv.rows) {
        const x = R.num(r[ix], csv.delim), y = R.num(r[iy], csv.delim);
        if (Number.isFinite(x) && Number.isFinite(y)) { xs.push(x); ys.push(y); }
      }
      return { xs, ys, names: [csv.columns[ix], csv.columns[iy]], dropped: csv.rows.length - xs.length };
    }
    const [xs, ys] = ds.make({ n: intIn("sim-n", 3, 100000, 300), seed: intIn("sim-seed", 0, 2 ** 31, 42), rho: numIn("sim-rho", -1, 1, 0.6) });
    return { xs, ys, names: [ds.xName, ds.yName], dropped: 0 };
  }

  // ---------- main analysis ----------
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
    const f = R.fit(xs, ys);
    current = { ds, xs, ys, f, names };
    renderData(xs, ys, names, f);
    renderSteps(f, names);
    renderVerify(f, names);
    drawScatter(); drawStd(); drawLoss();
  }

  function renderData(xs, ys, names, f) {
    const show = Math.min(xs.length, 12);
    let h = `<thead><tr><th>i</th><th>x<sub>i</sub> (${esc(names[0])})</th><th>y<sub>i</sub> (${esc(names[1])})</th><th>x<sub>i</sub> − x̄</th><th>y<sub>i</sub> − ȳ</th><th>(x<sub>i</sub> − x̄)(y<sub>i</sub> − ȳ)</th><th>ŷ<sub>i</sub></th><th>e<sub>i</sub> = y<sub>i</sub> − ŷ<sub>i</sub></th></tr></thead><tbody>`;
    for (let i = 0; i < show; i++) {
      const dx = xs[i] - f.mx, dy = ys[i] - f.my, yh = f.a + f.b * xs[i];
      h += `<tr><td>${i + 1}</td><td>${sg(xs[i])}</td><td>${sg(ys[i])}</td><td>${sg(dx)}</td><td>${sg(dy)}</td><td>${sg(dx * dy)}</td><td>${sg(yh)}</td><td>${sg(ys[i] - yh)}</td></tr>`;
    }
    if (xs.length > show) h += `<tr><td colspan="8" class="note">… ${xs.length - show} more rows</td></tr>`;
    h += `<tr class="tot"><th>Σ</th><td>${sg(f.sums.x)}</td><td>${sg(f.sums.y)}</td><td>0</td><td>0</td><td>${sg(f.Sxy)}</td><td>${sg(f.sums.y)}</td><td>0</td></tr></tbody>`;
    el("tbl-data").innerHTML = h;
  }

  function renderSteps(f, names) {
    const n = f.n;
    el("steps").innerHTML = [
      `n = ${n}&nbsp;&nbsp;&nbsp;Σx = ${sg(f.sums.x)}&nbsp;&nbsp;&nbsp;Σy = ${sg(f.sums.y)}&nbsp;&nbsp;&nbsp;Σx² = ${sg(f.sums.xx)}&nbsp;&nbsp;&nbsp;Σy² = ${sg(f.sums.yy)}&nbsp;&nbsp;&nbsp;Σxy = ${sg(f.sums.xy)}`,
      `x̄ = Σx/n = ${sg(f.mx)}&nbsp;&nbsp;&nbsp;ȳ = Σy/n = ${sg(f.my)}`,
      `S<sub>xx</sub> = Σ(x − x̄)² = Σx² − n x̄² = ${sg(f.Sxx)}&nbsp;&nbsp;&nbsp;S<sub>yy</sub> = ${sg(f.Syy)}&nbsp;&nbsp;&nbsp;S<sub>xy</sub> = Σ(x − x̄)(y − ȳ) = Σxy − n x̄ ȳ = ${sg(f.Sxy)}`,
      `σ<sub>x</sub>² = S<sub>xx</sub>/n = ${sg(f.varX)}&nbsp;&nbsp;&nbsp;σ<sub>y</sub>² = ${sg(f.varY)}&nbsp;&nbsp;&nbsp;σ<sub>xy</sub> = S<sub>xy</sub>/n = ${sg(f.cov)}`,
      `<strong>r = S<sub>xy</sub> / √(S<sub>xx</sub> S<sub>yy</sub>) = ${fx(f.r, 6)}</strong>`,
      `<span style="color:${ACCENT}">y on x</span>: b = S<sub>xy</sub>/S<sub>xx</sub> = ${fx(f.b, 6)},&nbsp;&nbsp;a = ȳ − b x̄ = ${fx(f.a, 6)}&nbsp;&nbsp;&nbsp;⇒&nbsp;&nbsp;<strong>ŷ = ${sg(f.a)} ${sgn(f.b)}·x</strong>`,
      `<span style="color:${ORANGE}">x on y</span>: b' = S<sub>xy</sub>/S<sub>yy</sub> = ${fx(f.b2, 6)},&nbsp;&nbsp;a' = x̄ − b' ȳ = ${fx(f.a2, 6)}&nbsp;&nbsp;&nbsp;⇒&nbsp;&nbsp;<strong>x̂ = ${sg(f.a2)} ${sgn(f.b2)}·y</strong>`,
      `SST = S<sub>yy</sub> = ${sg(f.SST)}&nbsp;&nbsp;=&nbsp;&nbsp;SSR ${sg(f.SSR)} + SSE ${sg(f.SSE)}&nbsp;&nbsp;&nbsp;R² = SSR/SST = ${fx(f.R2, 6)}`,
    ].join("<br>");
  }

  function renderVerify(f) {
    const diff = Math.abs(f.r - f.geo), diff2 = Math.abs(f.R2 - f.r * f.r);
    const thetaZ = Math.atan((1 - f.r * f.r) / (2 * Math.abs(f.r)));
    el("verify").innerHTML = `<table class="stats"><tbody>
      <tr><th>b · b'</th><td>${fx(f.b, 6)} × ${fx(f.b2, 6)} = ${fx(f.prod, 8)}</td></tr>
      <tr><th>r²</th><td>${fx(f.r * f.r, 8)}</td></tr>
      <tr><th>sign(S<sub>xy</sub>) · √(b · b')</th><td><strong>${fx(f.geo, 8)}</strong></td></tr>
      <tr><th>r</th><td><strong>${fx(f.r, 8)}</strong></td></tr>
      <tr><th>|r − sign·√(b b')|</th><td>${ex(diff)} ${diff < 1e-12 ? "✓ equal up to floating-point rounding" : "✗"}</td></tr>
      <tr><th>|R² − r²|</th><td>${ex(diff2)} ${diff2 < 1e-10 ? "✓" : "✗"}</td></tr>
      <tr><th>angle between the two lines</th><td>${fx((f.theta * 180) / Math.PI, 2)}° in the (x, y) units; ${fx((thetaZ * 180) / Math.PI, 2)}° in standard units (tan θ = (1 − r²)/(2|r|))</td></tr>
    </tbody></table>`;
  }

  // ---------- plots ----------
  function drawScatter() {
    const { xs, ys, f, names } = current;
    const { ctx, w, h } = setup(el("cv-scatter"));
    const [x0, x1] = range(xs), [y0, y1] = range(ys);
    const M = frame(ctx, w, h, x0, x1, y0, y1, { xl: names[0], yl: names[1] });
    // residual segments for small data sets: the vertical distances that y-on-x minimises
    if (xs.length <= 60) {
      ctx.strokeStyle = "rgba(43,95,217,0.35)"; ctx.lineWidth = 1;
      for (let i = 0; i < xs.length; i++) { ctx.beginPath(); ctx.moveTo(M.X(xs[i]), M.Y(ys[i])); ctx.lineTo(M.X(xs[i]), M.Y(f.a + f.b * xs[i])); ctx.stroke(); }
      ctx.strokeStyle = "rgba(217,138,43,0.35)";
      for (let i = 0; i < xs.length; i++) { ctx.beginPath(); ctx.moveTo(M.X(xs[i]), M.Y(ys[i])); ctx.lineTo(M.X(f.a2 + f.b2 * ys[i]), M.Y(ys[i])); ctx.stroke(); }
    }
    dots(ctx, M, xs, ys, "rgba(29,35,48,0.55)");
    const big = 1e3 * (x1 - x0 + y1 - y0);
    if (Number.isFinite(f.b)) line(ctx, M, [x0 - big, f.a + f.b * (x0 - big)], [x1 + big, f.a + f.b * (x1 + big)], ACCENT);
    if (Number.isFinite(f.b2)) line(ctx, M, [f.a2 + f.b2 * (y0 - big), y0 - big], [f.a2 + f.b2 * (y1 + big), y1 + big], ORANGE, [6, 4]);
    // centroid
    ctx.strokeStyle = RED; ctx.lineWidth = 2;
    const cx = M.X(f.mx), cy = M.Y(f.my);
    ctx.beginPath(); ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7); ctx.stroke();
    M.done();
    el("scatter-legend").innerHTML = `<span style="color:${ACCENT}">━ y on x: ŷ = ${sg(f.a)} ${sgn(f.b)}x</span>&nbsp;&nbsp;&nbsp;<span style="color:${ORANGE}">╍ x on y: x̂ = ${sg(f.a2)} ${sgn(f.b2)}y</span>&nbsp;&nbsp;&nbsp;<span style="color:${RED}">✛ centroid (x̄, ȳ)</span>` +
      (xs.length <= 60 ? "<br>Thin blue segments: vertical residuals (minimised by y on x). Thin orange: horizontal residuals (minimised by x on y)." : "");
  }

  function drawStd() {
    const { xs, ys, f } = current;
    const { ctx, w, h } = setup(el("cv-std"));
    const zx = xs.map((x) => (x - f.mx) / f.sX), zy = ys.map((y) => (y - f.my) / f.sY);
    const lim = Math.max(3, ...zx.map(Math.abs), ...zy.map(Math.abs)) * 1.05;
    const M = frame(ctx, w, h, -lim, lim, -lim, lim, { xl: "z_x = (x − x̄)/σ_x", yl: "z_y = (y − ȳ)/σ_y" });
    dots(ctx, M, zx, zy, "rgba(29,35,48,0.45)");
    line(ctx, M, [-lim, -lim * Math.sign(f.r || 1)], [lim, lim * Math.sign(f.r || 1)], MUTED, [2, 3]);
    line(ctx, M, [-lim, -lim * f.r], [lim, lim * f.r], ACCENT);
    if (f.r !== 0) line(ctx, M, [-lim * f.r, -lim], [lim * f.r, lim], ORANGE, [6, 4]);
    M.done();
    el("std-legend").innerHTML = `In standard units both regression coefficients equal r = ${fx(f.r, 4)}: <span style="color:${ACCENT}">ẑ<sub>y</sub> = r z<sub>x</sub></span> (slope r), <span style="color:${ORANGE}">ẑ<sub>x</sub> = r z<sub>y</sub></span> (slope 1/r in this picture). The dotted diagonal (slope ±1) lies between them: the regression lines coincide with it only when |r| = 1.`;
  }

  function drawLoss() {
    const { xs, ys, f } = current;
    const { ctx, w, h } = setup(el("cv-loss"));
    if (!Number.isFinite(f.b)) return;
    // Window: b ± 1.5·σ_y/σ_x, a along the valley a = ȳ − b x̄ ± 1.5 σ_y.
    const db = 1.5 * (f.sY / f.sX || 1), da = 1.5 * (f.sY || 1) + Math.abs(f.mx) * db;
    const b0 = f.b - db, b1 = f.b + db, a0 = f.a - da, a1 = f.a + da;
    const M = frame(ctx, w, h, b0, b1, a0, a1, { xl: "slope b", yl: "intercept a" });
    const G = 70, cells = [];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      const b = b0 + ((i + 0.5) / G) * (b1 - b0), a = a0 + ((j + 0.5) / G) * (a1 - a0);
      const s = Math.log(R.loss(xs, ys, a, b));
      cells.push([b, a, s]); if (s < lo) lo = s; if (s > hi) hi = s;
    }
    const cw = (M.X(b1) - M.X(b0)) / G + 1, ch = (M.Y(a0) - M.Y(a1)) / G + 1;
    for (const [b, a, s] of cells) {
      const t = (s - lo) / (hi - lo || 1);
      const band = Math.floor(t * 12) % 2 ? 0.06 : 0;
      const k = Math.min(1, 0.75 * (1 - t) + band), mix = (c) => Math.round(255 + (c - 255) * k);
      ctx.fillStyle = `rgb(${mix(43)},${mix(95)},${mix(217)})`;
      ctx.fillRect(M.X(b) - cw / 2, M.Y(a) - ch / 2, cw, ch);
    }
    // the valley ∂S/∂a = 0  ⇔  a = ȳ − b x̄
    line(ctx, M, [b0, f.my - b0 * f.mx], [b1, f.my - b1 * f.mx], MUTED, [4, 4]);
    ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(M.X(f.b), M.Y(f.a), 5, 0, 2 * Math.PI); ctx.fill();
    M.done();
    el("loss-legend").innerHTML = `Darker = smaller log S(a, b). The minimum (red) is at (b, a) = (${sg(f.b)}, ${sg(f.a)}), S<sub>min</sub> = SSE = ${sg(f.SSE)}. Dashed: the line ∂S/∂a = 0, i.e. a = ȳ − b x̄. S is a convex paraboloid, so the stationary point is the unique global minimum.`;
  }

  // ---------- §5.1 summary over all built-in datasets ----------
  function summaryTable() {
    const rows = [];
    for (const ds of R.DATASETS) {
      if (ds.custom) continue;
      const [xs, ys] = ds.make({ n: 300, seed: 42, rho: 0.6 });
      const f = R.fit(xs, ys);
      rows.push(`<tr><td>${esc(ds.label)}</td><td>${f.n}</td><td>${sg(f.a)} ${sgn(f.b)}x</td><td>${sg(f.a2)} ${sgn(f.b2)}y</td><td>${fx(f.b * f.b2, 5)}</td>` +
        `<td>${fx(f.geo, 6)}</td><td>${fx(f.r, 6)}</td><td>${ex(Math.abs(f.r - f.geo))}</td></tr>`);
    }
    el("tbl-summary").innerHTML = rows.join("");
  }

  // ---------- §5.2 stress test: many random datasets ----------
  function stressTest() {
    const K = intIn("st-k", 10, 100000, 10000), rand = R.rng(intIn("st-seed", 0, 2 ** 31, 7));
    let worst = 0, worstRel = 0, pos = 0, neg = 0, ge1 = 0;
    for (let k = 0; k < K; k++) {
      const n = 3 + Math.floor(rand() * 200), rho = 2 * rand() - 1;
      const scaleX = 10 ** (4 * rand() - 2), scaleY = 10 ** (4 * rand() - 2), shiftX = 1000 * (rand() - 0.5), shiftY = 1000 * (rand() - 0.5);
      const [zx, zy] = R.bivariateNormal({ n, rho, seed: Math.floor(rand() * 2 ** 31) });
      const xs = zx.map((v) => shiftX + scaleX * v), ys = zy.map((v) => shiftY + scaleY * v);
      const f = R.fit(xs, ys);
      const d = Math.abs(f.r - f.geo);
      if (d > worst) worst = d;
      if (d / Math.abs(f.r) > worstRel) worstRel = d / Math.abs(f.r);
      if (f.r > 0) pos++; else neg++;
      if (Math.abs(f.b * f.b2) > 1 + 1e-12) ge1++;
    }
    el("stress-out").innerHTML = `<table class="stats"><tbody>
      <tr><th>random datasets</th><td>${K} (n from 3 to 202, ρ ~ U(−1, 1), scales 10⁻² … 10², shifts up to ±500)</td></tr>
      <tr><th>with r &gt; 0 / r &lt; 0</th><td>${pos} / ${neg}</td></tr>
      <tr><th>max |r − sign(S<sub>xy</sub>)√(b b')|</th><td>${ex(worst)}</td></tr>
      <tr><th>max relative difference</th><td>${ex(worstRel)}</td></tr>
      <tr><th>datasets with b·b' &gt; 1</th><td>${ge1} (always 0: b·b' = r² ≤ 1)</td></tr>
    </tbody></table>`;
  }

  // ---------- §4 the exact discrete computation ----------
  function parseList(s) { return s.split(/[\s,;]+/).filter(Boolean).map(Number); }
  function runJoint() {
    const mode = el("j-mode").value;
    el("j-marg").hidden = mode !== "prod";
    let res, xv, yv;
    let msg = "";
    if (mode === "prod") {
      xv = parseList(el("j-xv").value); yv = parseList(el("j-yv").value);
      let px = parseList(el("j-px").value), py = parseList(el("j-py").value);
      if (!xv.length || xv.length !== px.length || !yv.length || yv.length !== py.length || [...xv, ...yv, ...px, ...py].some((v) => !Number.isFinite(v)) || [...px, ...py].some((v) => v < 0)) {
        el("j-out").innerHTML = '<p class="warn">Each variable needs as many non-negative probabilities as values.</p>'; el("tbl-joint").innerHTML = ""; return;
      }
      const sx = px.reduce((a, b) => a + b, 0), sy = py.reduce((a, b) => a + b, 0);
      if (Math.abs(sx - 1) > 1e-9 || Math.abs(sy - 1) > 1e-9) msg = `<p class="note">Probabilities normalised (they summed to ${sg(sx)} and ${sg(sy)}).</p>`;
      px = px.map((p) => p / sx); py = py.map((q) => q / sy);
      res = R.productLaw(xv, px, yv, py);
    } else if (mode === "square") {
      xv = [-1, 0, 1]; yv = [0, 1];
      res = R.expectations(xv, yv, [[0, 1 / 3], [1 / 3, 0], [0, 1 / 3]]);
    } else {
      xv = [0, 1]; yv = [0, 1];
      res = R.expectations(xv, yv, [[0.4, 0.1], [0.1, 0.4]]);
    }
    let h = `<thead><tr><th>X \\ Y</th>${yv.map((y) => `<th>${sg(y)}</th>`).join("")}<th>p<sub>X</sub></th></tr></thead><tbody>`;
    res.P.forEach((row, i) => {
      h += `<tr><th>${sg(xv[i])}</th>${row.map((p, j) => {
        const prod = res.pX[i] * res.pY[j], ok = Math.abs(p - prod) < 1e-12;
        return `<td${ok ? "" : ' style="background:rgba(217,72,43,0.15)"'}>${fx(p, 4)}<br><span class="note">${fx(res.pX[i], 3)}·${fx(res.pY[j], 3)} = ${fx(prod, 4)}</span></td>`;
      }).join("")}<td class="tot">${fx(res.pX[i], 4)}</td></tr>`;
    });
    h += `<tr class="tot"><th>p<sub>Y</sub></th>${res.pY.map((q) => `<td>${fx(q, 4)}</td>`).join("")}<td>${fx(res.tot, 4)}</td></tr></tbody>`;
    el("tbl-joint").innerHTML = h;
    const terms = [];
    res.P.forEach((row, i) => row.forEach((p, j) => { if (p > 0) terms.push(`${sg(xv[i], 3)}·${sg(yv[j], 3)}·${fx(p, 4)}`); }));
    el("j-out").innerHTML = msg + `<div class="eq">
      E[X] = ${fx(res.EX, 6)}&nbsp;&nbsp;&nbsp;E[Y] = ${fx(res.EY, 6)}&nbsp;&nbsp;&nbsp;E[X]·E[Y] = ${fx(res.EX * res.EY, 6)}<br>
      E[XY] = Σ<sub>i,j</sub> x<sub>i</sub> y<sub>j</sub> p<sub>ij</sub> = ${terms.length <= 12 ? terms.join(" + ") : terms.slice(0, 12).join(" + ") + " + …"} = ${fx(res.EXY, 6)}<br>
      <strong>Cov(X, Y) = E[XY] − E[X]E[Y] = ${sg(res.cov, 6)}</strong>&nbsp;&nbsp;&nbsp;ρ = ${Number.isFinite(res.rho) ? sg(res.rho, 6) : "undefined (a variance is 0)"}</div>
      <p><strong>${res.factorizes ? "The joint law factorises (independent)" : "The joint law does not factorise: the red cells have p<sub>ij</sub> ≠ p<sub>i</sub>q<sub>j</sub> (dependent)"}</strong> and
      <strong>${Math.abs(res.cov) < 1e-12 ? "Cov = 0 (uncorrelated)" : "Cov ≠ 0 (correlated)"}</strong>.
      ${res.factorizes ? "Whatever values and probabilities you type, Cov comes out 0 (up to rounding): this is the theorem." : mode === "square" ? "Uncorrelated but dependent: Y = X² is a function of X, so the converse of the theorem fails." : "Dependent and correlated: the contrapositive of the theorem (Cov ≠ 0 ⇒ dependent) at work."}</p>`;
  }

  // ---------- §5.3 distribution of r under independence ----------
  let nullCache = null;
  function runNull() {
    const n = intIn("nr-n", 4, 5000, 30), M = intIn("nr-m", 100, 50000, 5000), gen = el("nr-gen").value;
    const rs = R.nullR({ n, M, seed: 2026, gen });
    let m = 0, s = 0;
    for (const v of rs) { m += v; s += v * v; }
    m /= M; const sd = Math.sqrt(s / M - m * m);
    const crit = 1.96 / Math.sqrt(n);
    const out = rs.filter((v) => Math.abs(v) > crit).length / M;
    nullCache = { rs, n, m, sd };
    el("null-out").innerHTML = `<table class="stats"><tbody>
      <tr><th>mean of r</th><td>${fx(m, 5)} (theory: ≈ 0)</td></tr>
      <tr><th>sd of r</th><td>${fx(sd, 5)} (theory: 1/√(n − 1) = ${fx(1 / Math.sqrt(n - 1), 5)})</td></tr>
      <tr><th>sd of √n · r</th><td>${fx(sd * Math.sqrt(n), 4)} (→ 1 as n grows)</td></tr>
      <tr><th>fraction with |r| &gt; 1.96/√n = ${fx(crit, 4)}</th><td>${(100 * out).toFixed(2)}% (≈ 5%)</td></tr>
    </tbody></table>`;
    drawNull();
  }
  function drawNull() {
    if (!nullCache) return;
    const { rs, n, sd } = nullCache;
    const { ctx, w, h } = setup(el("cv-null"));
    const lim = Math.min(1, Math.max(5 * sd, 0.05)), B = 50, bins = new Array(B).fill(0), bw = (2 * lim) / B;
    for (const v of rs) { const k = Math.floor((v + lim) / bw); if (k >= 0 && k < B) bins[k]++; }
    const dens = bins.map((c) => c / (rs.length * bw));
    const s0 = 1 / Math.sqrt(n - 1), pdf = (x) => Math.exp(-(x * x) / (2 * s0 * s0)) / (s0 * Math.sqrt(2 * Math.PI));
    const top = Math.max(...dens, pdf(0)) * 1.1;
    const M = frame(ctx, w, h, -lim, lim, 0, top, { xl: "sample r", yl: "density" });
    ctx.fillStyle = "rgba(43,95,217,0.45)";
    dens.forEach((d, k) => { const x = -lim + k * bw; ctx.fillRect(M.X(x), M.Y(d), M.X(x + bw) - M.X(x) - 1, M.Y(0) - M.Y(d)); });
    ctx.strokeStyle = RED; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 200; i++) { const x = -lim + (2 * lim * i) / 200; i ? ctx.lineTo(M.X(x), M.Y(pdf(x))) : ctx.moveTo(M.X(x), M.Y(pdf(x))); }
    ctx.stroke();
    M.done();
  }

  // ---------- wiring ----------
  el("dataset").innerHTML = R.DATASETS.map((d) => `<option value="${d.id}">${esc(d.label)}</option>`).join("");
  el("csv").value = R.SAMPLE_CSV;
  el("controls").addEventListener("submit", (e) => { e.preventDefault(); run(); });
  for (const id of ["dataset", "csv-x", "csv-y", "csv-header"]) el(id).addEventListener("change", () => { if (id === "csv-header") { el("csv-x").value = ""; el("csv-y").value = ""; } run(); });
  el("csv-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then((text) => { el("csv").value = text; el("csv-x").innerHTML = ""; el("csv-y").innerHTML = ""; el("dataset").value = "custom"; run(); });
  });
  el("stress-form").addEventListener("submit", (e) => { e.preventDefault(); stressTest(); });
  el("joint-form").addEventListener("submit", (e) => { e.preventDefault(); runJoint(); });
  el("j-mode").addEventListener("change", runJoint);
  el("null-form").addEventListener("submit", (e) => { e.preventDefault(); runNull(); });
  window.addEventListener("resize", () => { if (current) { drawScatter(); drawStd(); drawLoss(); } drawNull(); });

  run();
  runJoint();
  summaryTable();
  stressTest();
  runNull();
})();
