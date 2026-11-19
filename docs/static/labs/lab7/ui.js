// UI for Lab 7: contingency tables, independence and the χ² test.
(function () {
  const el = (id) => document.getElementById(id);
  const Chi = Lab7Chi, D = Lab7Data;
  const MUTED = "#5b6475", GRID = "#e2e6ee", RED = "#d9482b", ACCENT = "#2b5fd9";
  const PALETTE = ["#2b5fd9", "#d98a2b", "#2b9d6a", "#d9482b", "#7a4fd1", "#1f9bb5", "#b5487a", "#8a94a6"];
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const fx = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : "—");
  const pct = (v) => (Number.isFinite(v) ? (100 * v).toFixed(1) + "%" : "—");
  const fp = (p) => (!Number.isFinite(p) ? "—" : p === 0 ? "< 1e-300" : p < 1e-4 ? p.toExponential(2) : p.toFixed(4));

  // ---------- canvas helpers (same style as Labs 4–6) ----------
  function setup(canvas) {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = "11px sans-serif";
    return { ctx, w, h };
  }

  // ---------- state ----------
  let current = null; // { ds, records, a, perm }
  let csv = null;     // parsed custom CSV

  function datasetById(id) { return D.DATASETS.find((d) => d.id === id); }
  function alpha() { return parseFloat(el("alpha").value); }
  function intIn(id, lo, hi, def) { const v = parseInt(el(id).value, 10); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : def; }

  // Build the records of the selected dataset; for a CSV, [x, f] from the two chosen columns.
  function loadRecords(ds) {
    if (ds.simulated) {
      return ds.make({ n: intIn("sim-n", 20, 100000, 600), lambda: Math.min(Math.max(parseFloat(el("sim-lambda").value) || 0, 0), 1), seed: intIn("sim-seed", 0, 2 ** 31, 42) });
    }
    if (ds.custom) {
      csv = Chi.parseCSV(el("csv").value, el("csv-header").checked);
      fillColumnSelects();
      const ix = parseInt(el("csv-x").value, 10), iff = parseInt(el("csv-f").value, 10);
      return csv.rows.map((r) => [r[ix], r[iff]]).filter(([x, f]) => x !== "" && f !== "");
    }
    return ds.make();
  }

  function fillColumnSelects() {
    for (const [id, def] of [["csv-x", 0], ["csv-f", 1]]) {
      const s = el(id), prev = s.value;
      const opts = csv.columns.map((c, i) => `<option value="${i}">${esc(c)}</option>`).join("");
      if (s.innerHTML !== opts) s.innerHTML = opts;
      s.value = prev !== "" && prev < csv.columns.length ? prev : Math.min(def, csv.columns.length - 1);
    }
  }

  function names(ds) {
    if (!ds.custom || !csv) return [ds.xName, ds.fName];
    return [csv.columns[el("csv-x").value] || "X", csv.columns[el("csv-f").value] || "F"];
  }

  // ---------- tables ----------
  // Generic r × c table with totals. cell(i, j) → html; rowTot(i), colTot(j), grand → html (or null to omit).
  function table(a, xName, fName, cell, { rowTot, colTot, grand, rowHead = "Total", colHead = "Total", shade } = {}) {
    let h = `<thead><tr><th>${esc(xName)} \\ ${esc(fName)}</th>` + a.fs.map((f) => `<th>${esc(f)}</th>`).join("") + (rowTot ? `<th>${colHead}</th>` : "") + "</tr></thead><tbody>";
    a.xs.forEach((x, i) => {
      h += `<tr><th>${esc(x)}</th>` + a.fs.map((_, j) => `<td${shade ? ` style="background:${shade(i, j)}"` : ""}>${cell(i, j)}</td>`).join("") + (rowTot ? `<td class="tot">${rowTot(i)}</td>` : "") + "</tr>";
    });
    if (colTot) h += `<tr class="tot"><th>${rowHead}</th>` + a.fs.map((_, j) => `<td>${colTot(j)}</td>`).join("") + (rowTot ? `<td>${grand}</td>` : "") + "</tr>";
    return h + "</tbody>";
  }

  // Blue for "more than expected", red for "fewer than expected"; saturation grows with |adjusted residual|.
  function residColor(z) {
    const t = Math.min(Math.abs(z) / 6, 1) * 0.55;
    return z >= 0 ? `rgba(43,95,217,${t})` : `rgba(217,72,43,${t})`;
  }

  function renderTables(a, records, ds) {
    const [xn, fn] = names(ds);
    const show = records.slice(0, 12);
    const extra = ds.third ? `<th>${esc(ds.third)}</th>` : "";
    el("tbl-raw").innerHTML = `<thead><tr><th>#</th><th>${esc(xn)} (X)</th><th>${esc(fn)} (F)</th>${extra}</tr></thead><tbody>` +
      show.map((r, t) => `<tr><td>${t + 1}</td><td>${esc(r[0])}</td><td>${esc(r[1])}</td>${ds.third ? `<td>${esc(r[2])}</td>` : ""}</tr>`).join("") +
      (records.length > show.length ? `<tr><td colspan="${ds.third ? 4 : 3}" class="note">… ${(records.length - show.length).toLocaleString("en")} more records</td></tr>` : "") + "</tbody>";

    el("tbl-obs").innerHTML = table(a, xn, fn, (i, j) => a.O[i][j], { rowTot: (i) => a.rowTot[i], colTot: (j) => a.colTot[j], grand: a.n });
    el("tbl-joint").innerHTML = table(a, xn, fn, (i, j) => fx(a.joint[i][j], 4), { rowTot: (i) => fx(a.pX[i], 4), colTot: (j) => fx(a.pF[j], 4), grand: "1.0000" });
    el("tbl-condF").innerHTML = table(a, xn, fn, (i, j) => pct(a.condFgivenX[i][j]),
      { rowTot: () => "100%", colTot: (j) => pct(a.pF[j]), grand: "100%", rowHead: `Marginal of ${esc(fn)}` });
    el("tbl-condX").innerHTML = table(a, xn, fn, (i, j) => pct(a.condXgivenF[i][j]),
      { rowTot: (i) => pct(a.pX[i]), colTot: () => "100%", grand: "100%", colHead: `Marginal of ${esc(xn)}` });
    el("tbl-exp").innerHTML = table(a, xn, fn, (i, j) => `${fx(a.E[i][j], 2)}${a.E[i][j] < 5 ? " ⚠" : ""}`,
      { rowTot: (i) => a.rowTot[i], colTot: (j) => a.colTot[j], grand: a.n });
    el("tbl-resid").innerHTML = table(a, xn, fn,
      (i, j) => `<strong>${(a.O[i][j] - a.E[i][j] >= 0 ? "+" : "") + fx(a.O[i][j] - a.E[i][j], 1)}</strong><br>` +
        `<span class="note">χ² ${fx(a.contrib[i][j], 2)} · z ${(a.adjResid[i][j] >= 0 ? "+" : "") + fx(a.adjResid[i][j], 2)}</span>`,
      { rowTot: (i) => fx(a.contrib[i].reduce((s, v) => s + v, 0), 2), colTot: (j) => fx(a.contrib.reduce((s, row) => s + row[j], 0), 2), grand: `<strong>${fx(a.chi2, 2)}</strong>`, rowHead: "Σ contributions", colHead: "Σ contributions", shade: (i, j) => residColor(a.adjResid[i][j]) });
  }

  function renderTest(a, perm, ds) {
    const al = alpha(), crit = a.df > 0 ? Chi.chi2Quantile(al, a.df) : NaN;
    const [xn, fn] = names(ds);
    const rows = [
      ["Sample size n", a.n.toLocaleString("en")],
      ["Table size r × c", `${a.r} × ${a.c}`],
      ["Pearson χ² = Σ (O − E)² / E", `<strong>${fx(a.chi2, 3)}</strong>`],
      ["Degrees of freedom (r − 1)(c − 1)", a.df],
      [`Critical value χ²<sub>${a.df}; ${al}</sub>`, fx(crit, 3)],
      ["p-value P(χ²<sub>df</sub> ≥ χ²<sub>obs</sub>)", `<strong>${fp(a.p)}</strong>`],
      [`Permutation p-value (${perm.M.toLocaleString("en")} shuffles of F)`, `${fp(perm.p)}${perm.p <= 1 / (perm.M + 1) + 1e-12 ? " (no shuffle reached χ²<sub>obs</sub>: p < " + fp(2 / (perm.M + 1)) + ")" : ""}`],
      ["Likelihood-ratio G = 2 Σ O ln(O/E), p-value", `${fx(a.G, 3)}, p = ${fp(a.pG)}`],
    ];
    if (a.yates) rows.push(["Yates-corrected χ² (2 × 2), p-value", `${fx(a.yates.chi2, 3)}, p = ${fp(a.yates.p)}`]);
    rows.push(
      ["Cramér's V = √(χ² / (n·(min(r, c) − 1)))", `${fx(a.V, 4)} (${Chi.strength(a.V, a.k)})`],
      ["Contingency coefficient C = √(χ² / (χ² + n))", fx(a.C, 4)],
      ["Smallest expected frequency", `${fx(a.minE, 2)}; cells with E < 5: ${a.small} of ${a.r * a.c}`],
    );
    el("tbl-test").innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");

    // Verdict in words.
    const reject = a.p < al;
    const big = [];
    a.xs.forEach((x, i) => a.fs.forEach((f, j) => big.push({ x, f, z: a.adjResid[i][j], o: a.O[i][j], e: a.E[i][j], cf: a.condFgivenX[i][j], pf: a.pF[j] })));
    big.sort((p, q) => Math.abs(q.z) - Math.abs(p.z));
    const drivers = big.filter((b) => Math.abs(b.z) > 1.96).slice(0, 3).map((b) =>
      `<li><code>${esc(xn)} = ${esc(b.x)}</code>: ${pct(b.cf)} have <code>${esc(fn)} = ${esc(b.f)}</code> against ${pct(b.pf)} overall ` +
      `(${b.o} observed vs ${fx(b.e, 1)} expected, adjusted residual ${(b.z >= 0 ? "+" : "") + fx(b.z, 2)})</li>`).join("");
    let html = reject
      ? `<p><strong>Reject H<sub>0</sub> at level α = ${al}.</strong> χ² = ${fx(a.chi2, 2)} &gt; ${fx(crit, 2)} (p = ${fp(a.p)}): the observed table is too far from the
         table of expected counts for the difference to be plausibly due to sampling variability. <code>${esc(xn)}</code> and <code>${esc(fn)}</code> are
         <strong>statistically dependent (associated)</strong>. The strength of the association is <strong>${Chi.strength(a.V, a.k)}</strong> (Cramér's V = ${fx(a.V, 3)}).</p>`
      : `<p><strong>Do not reject H<sub>0</sub> at level α = ${al}.</strong> χ² = ${fx(a.chi2, 2)} ≤ ${fx(crit, 2)} (p = ${fp(a.p)}): the differences between observed and expected
         counts are compatible with chance. The data are <strong>consistent with independence</strong> of <code>${esc(xn)}</code> and <code>${esc(fn)}</code>; this is not a proof of
         independence (a weak dependence may simply be undetectable with n = ${a.n}).</p>`;
    if (drivers) html += `<p>Cells that deviate most from independence (|adjusted residual| &gt; 1.96):</p><ul>${drivers}</ul>`;
    if (!a.cochranOK) html += `<p class="warn">⚠ Cochran's rule is violated (some E &lt; 1 or more than 20% of the cells with E &lt; 5): the χ² approximation is unreliable,
      trust the permutation p-value instead (or merge sparse categories).</p>`;
    if (a.df === 0) html = `<p class="warn">⚠ One of the variables has a single level: there is nothing to test.</p>`;
    el("verdict").innerHTML = html;
  }

  // ---------- plots ----------
  // Mosaic plot: column widths ∝ f_i· (marginal of X), heights ∝ f(F = j | X = i).
  // Under perfect independence every column is split at the same heights (the dashed lines).
  function drawMosaic(a, ds) {
    const c = setup(el("cv-mosaic")), ctx = c.ctx;
    const pad = { l: 10, r: 10, t: 10, b: 38 }, W = c.w - pad.l - pad.r, H = c.h - pad.t - pad.b, gap = 3;
    const usable = W - gap * (a.r - 1);
    let x = pad.l;
    a.xs.forEach((lab, i) => {
      const w = usable * a.pX[i];
      let y = pad.t + H;
      a.fs.forEach((_, j) => {
        const h = H * a.condFgivenX[i][j];
        ctx.fillStyle = PALETTE[j % PALETTE.length]; ctx.globalAlpha = 0.75;
        ctx.fillRect(x, y - h, w, h);
        ctx.globalAlpha = 1; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.strokeRect(x, y - h, w, h);
        y -= h;
      });
      ctx.fillStyle = MUTED; ctx.textAlign = "center";
      ctx.save(); ctx.beginPath(); ctx.rect(x, 0, w, c.h); ctx.clip();
      ctx.fillText(lab, x + w / 2, pad.t + H + 14);
      ctx.fillText(pct(a.pX[i]), x + w / 2, pad.t + H + 27);
      ctx.restore();
      x += w + gap;
    });
    // Independence reference: cumulative marginal of F.
    ctx.strokeStyle = "#111"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
    let cum = 0;
    a.pF.slice(0, -1).forEach((p) => { cum += p; const y = pad.t + H * (1 - cum); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + W, y); ctx.stroke(); });
    ctx.setLineDash([]);
    el("mosaic-legend").innerHTML = a.fs.map((f, j) => `<span style="color:${PALETTE[j % PALETTE.length]};white-space:nowrap">■ ${esc(f)}</span>`).join("&emsp;") +
      `&emsp;<span style="white-space:nowrap">- - - marginal of ${esc(names(ds)[1])} (where every column would be split under independence)</span>`;
  }

  // Null distribution: histogram of the permuted χ² values, χ²_df density, observed value.
  function drawNull(a, perm) {
    const c = setup(el("cv-null")), ctx = c.ctx;
    const pad = { l: 44, r: 10, t: 10, b: 24 };
    const sorted = Float64Array.from(perm.stats).sort();
    const q999 = Math.max(sorted[Math.floor(0.999 * (sorted.length - 1))], Chi.chi2Quantile(0.001, a.df));
    const xmax = a.chi2 <= q999 * 1.4 ? Math.max(q999, a.chi2) * 1.08 : q999 * 1.15;
    const B = 40, bw = xmax / B, bins = new Array(B).fill(0);
    for (const s of perm.stats) if (s < xmax) bins[Math.floor(s / bw)]++;
    const dens = bins.map((k) => k / (perm.M * bw));
    let ymax = Math.max(...dens);
    for (let t = 1; t <= 200; t++) { const v = Chi.chi2PDF((xmax * t) / 200, a.df); if (Number.isFinite(v)) ymax = Math.max(ymax, Math.min(v, 2 * ymax)); }
    ymax *= 1.1;
    const X = (v) => pad.l + (v / xmax) * (c.w - pad.l - pad.r), Y = (v) => c.h - pad.b - (v / ymax) * (c.h - pad.t - pad.b);
    ctx.strokeStyle = GRID; ctx.fillStyle = MUTED; ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) { const v = (ymax * i) / 4; ctx.beginPath(); ctx.moveTo(pad.l, Y(v)); ctx.lineTo(c.w - pad.r, Y(v)); ctx.stroke(); ctx.fillText(v.toFixed(3), pad.l - 4, Y(v) + 4); }
    ctx.textAlign = "center";
    for (let i = 0; i <= 5; i++) { const v = (xmax * i) / 5; ctx.fillText(v.toFixed(1), X(v), c.h - pad.b + 14); }
    // rejection region
    const crit = Chi.chi2Quantile(alpha(), a.df);
    if (crit < xmax) { ctx.fillStyle = "rgba(217,72,43,0.08)"; ctx.fillRect(X(crit), pad.t, X(xmax) - X(crit), c.h - pad.b - pad.t); }
    ctx.fillStyle = "rgba(43,95,217,0.35)";
    dens.forEach((d, b) => ctx.fillRect(X(b * bw) + 0.5, Y(d), X(bw) - X(0) - 1, Y(0) - Y(d)));
    ctx.strokeStyle = "#111"; ctx.lineWidth = 1.8; ctx.beginPath();
    let pen = false;
    for (let t = 1; t <= 300; t++) {
      const v = (xmax * t) / 300, y = Chi.chi2PDF(v, a.df);
      if (!Number.isFinite(y) || y > ymax * 1.5) { pen = false; continue; }
      pen ? ctx.lineTo(X(v), Y(Math.min(y, ymax))) : ctx.moveTo(X(v), Y(Math.min(y, ymax)));
      pen = true;
    }
    ctx.stroke();
    // observed statistic
    ctx.strokeStyle = RED; ctx.fillStyle = RED; ctx.lineWidth = 2; ctx.font = "12px sans-serif";
    if (a.chi2 < xmax) {
      ctx.beginPath(); ctx.moveTo(X(a.chi2), pad.t); ctx.lineTo(X(a.chi2), c.h - pad.b); ctx.stroke();
      ctx.textAlign = a.chi2 > xmax * 0.6 ? "right" : "left";
      ctx.fillText(` χ²obs = ${a.chi2.toFixed(2)} `, X(a.chi2), pad.t + 48);
    } else {
      ctx.textAlign = "right";
      ctx.fillText(`χ²obs = ${a.chi2.toFixed(1)} →  (far off the scale)`, c.w - pad.r - 4, pad.t + 48);
    }
    ctx.textAlign = "right"; ctx.fillStyle = MUTED; ctx.font = "11px sans-serif";
    ctx.fillText(`bars: ${perm.M} permutations`, c.w - pad.r - 4, pad.t + 12);
    ctx.fillText(`curve: χ² density, df = ${a.df} · shaded: rejection region α = ${alpha()}`, c.w - pad.r - 4, pad.t + 26);
  }

  // ---------- main analysis ----------
  function run() {
    const ds = datasetById(el("dataset").value);
    el("sim-controls").hidden = !ds.simulated;
    el("csv-controls").hidden = !ds.custom;
    el("ds-source").textContent = ds.source;
    const records = loadRecords(ds);
    const t = Chi.crosstab(records, ds.custom ? {} : ds);
    if (t.xs.length < 1 || t.fs.length < 1 || !records.length) {
      el("verdict").innerHTML = `<p class="warn">⚠ No usable records: check the data and the chosen columns.</p>`;
      return;
    }
    const a = Chi.analyse(t);
    const perm = a.df > 0 ? Chi.permutationTest(records, a, intIn("perm-m", 100, 20000, 2000), 12345) : { stats: new Float64Array(0), p: NaN, M: 0 };
    current = { ds, records, a, perm };
    renderTables(a, records, ds);
    renderTest(a, perm, ds);
    drawMosaic(a, ds);
    if (a.df > 0) drawNull(a, perm);
  }

  // ---------- all built-in datasets side by side ----------
  function summaryTable() {
    el("tbl-summary").innerHTML = D.DATASETS.filter((d) => !d.custom).map((ds) => {
      const recs = ds.simulated ? ds.make({ n: 600, lambda: 0.3, seed: 42 }) : ds.make();
      const a = Chi.analyse(Chi.crosstab(recs, ds));
      return `<tr><td>${esc(ds.label)}${ds.simulated ? " (n = 600, λ = 0.3, seed 42)" : ""}</td><td>${a.n}</td><td>${a.r} × ${a.c}</td><td>${fx(a.chi2, 2)}</td><td>${a.df}</td>` +
        `<td>${fp(a.p)}</td><td>${fx(a.V, 3)} (${Chi.strength(a.V, a.k)})</td><td>${a.p < 0.05 ? "dependent" : "no evidence against independence"}</td></tr>`;
    }).join("");
  }

  // ---------- repeated simulation: type I error and power ----------
  function runPower() {
    const n = intIn("pw-n", 20, 20000, 600), R = intIn("pw-r", 50, 5000, 500), al = alpha();
    const ds = datasetById("cyber");
    const lambdas = [0, 0.05, 0.1, 0.2, 0.3, 0.5];
    el("tbl-power").innerHTML = lambdas.map((lam) => {
      let rej = 0, sv = 0;
      for (let s = 1; s <= R; s++) {
        const a = Chi.analyse(Chi.crosstab(D.simulateIncidents(n, lam, 1000 * s + Math.round(lam * 100)), ds));
        if (a.p < al) rej++;
        sv += a.V;
      }
      // Population Cramér's V for this λ (the "true" strength of the dependence).
      const P = D.ATTACKS.map((_, i) => D.outcomeProbs(i, lam).map((q) => q * D.ATTACK_P[i]));
      const pF = D.OUTCOMES.map((_, j) => P.reduce((s, row) => s + row[j], 0));
      let phi2 = 0;
      P.forEach((row, i) => row.forEach((q, j) => { const e = D.ATTACK_P[i] * pF[j]; phi2 += (q - e) ** 2 / e; }));
      const V = Math.sqrt(phi2 / 2);
      return `<tr><td>${lam}</td><td>${fx(V, 3)}</td><td>${fx(sv / R, 3)}</td><td><strong>${pct(rej / R)}</strong></td><td>${lam === 0 ? "type I error rate (should be ≈ α)" : "power"}</td></tr>`;
    }).join("");
  }

  // ---------- Simpson's paradox: Berkeley by department ----------
  function berkeleyTable() {
    const ds = datasetById("berkeley"), recs = ds.make();
    const rows = [];
    let sumChi = 0;
    for (const dept of Object.keys(D.BERKELEY)) {
      const a = Chi.analyse(Chi.crosstab(recs.filter((r) => r[2] === dept), ds));
      sumChi += a.chi2;
      rows.push(`<tr><td>${dept}</td><td>${a.rowTot[0]}</td><td>${pct(a.condFgivenX[0][0])}</td><td>${a.rowTot[1]}</td><td>${pct(a.condFgivenX[1][0])}</td>` +
        `<td>${pct(a.pF[0])}</td><td>${fx(a.chi2, 2)}</td><td>${fp(a.p)}</td></tr>`);
    }
    const all = Chi.analyse(Chi.crosstab(recs, ds));
    rows.push(`<tr class="tot"><td>All six (pooled)</td><td>${all.rowTot[0]}</td><td>${pct(all.condFgivenX[0][0])}</td><td>${all.rowTot[1]}</td><td>${pct(all.condFgivenX[1][0])}</td>` +
      `<td>${pct(all.pF[0])}</td><td>${fx(all.chi2, 2)}</td><td>${fp(all.p)}</td></tr>`);
    rows.push(`<tr><td colspan="6">Sum of the six within-department χ² (df = 6)</td><td>${fx(sumChi, 2)}</td><td>${fp(Chi.chi2SF(sumChi, 6))}</td></tr>`);
    const sum5 = sumChi - Chi.analyse(Chi.crosstab(recs.filter((r) => r[2] === "A"), ds)).chi2;
    rows.push(`<tr><td colspan="6">… without department A (df = 5)</td><td>${fx(sum5, 2)}</td><td>${fp(Chi.chi2SF(sum5, 5))}</td></tr>`);
    el("tbl-berkeley").innerHTML = rows.join("");
  }

  // ---------- wiring ----------
  el("dataset").innerHTML = D.DATASETS.map((d) => `<option value="${d.id}">${esc(d.label)}</option>`).join("");
  el("csv").value = D.SAMPLE_CSV;
  el("controls").addEventListener("submit", (e) => { e.preventDefault(); run(); });
  for (const id of ["dataset", "alpha", "csv-x", "csv-f", "csv-header"]) el(id).addEventListener("change", () => { if (id === "csv-header") { el("csv-x").value = ""; el("csv-f").value = ""; } run(); });
  el("csv-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then((text) => { el("csv").value = text; el("csv-x").innerHTML = ""; el("csv-f").innerHTML = ""; run(); });
  });
  el("power-form").addEventListener("submit", (e) => { e.preventDefault(); runPower(); });
  window.addEventListener("resize", () => { if (!current) return; drawMosaic(current.a, current.ds); if (current.a.df > 0) drawNull(current.a, current.perm); });

  run();
  summaryTable();
  berkeleyTable();
  runPower();
})();
