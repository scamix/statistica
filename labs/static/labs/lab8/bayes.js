// Lab 8, part 2: Bayes' theorem — diagnostic tests, Beta–Binomial updating, Caesar keys as hypotheses.
(function (root) {
  // log Γ(x), Lanczos approximation (g = 7, n = 9), x > 0.
  const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    x -= 1;
    let a = LANCZOS[0];
    const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  const lbeta = (a, b) => lgamma(a) + lgamma(b) - lgamma(a + b);

  function betaPdf(x, a, b) {
    if (x <= 0 || x >= 1) {
      if ((x === 0 && a < 1) || (x === 1 && b < 1)) return Infinity;
      if ((x === 0 && a === 1) || (x === 1 && b === 1)) return Math.exp(-lbeta(a, b));
      return 0;
    }
    return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - lbeta(a, b));
  }

  // Continued fraction for the incomplete beta (Lentz), as in Numerical Recipes.
  function betacf(x, a, b) {
    const TINY = 1e-300;
    let c = 1, d = 1 - ((a + b) * x) / (a + 1);
    d = Math.abs(d) < TINY ? TINY : d; d = 1 / d;
    let h = d;
    for (let m = 1; m <= 500; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
      d = 1 + aa * d; d = Math.abs(d) < TINY ? TINY : d; c = 1 + aa / c; c = Math.abs(c) < TINY ? TINY : c; d = 1 / d; h *= d * c;
      aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
      d = 1 + aa * d; d = Math.abs(d) < TINY ? TINY : d; c = 1 + aa / c; c = Math.abs(c) < TINY ? TINY : c; d = 1 / d;
      const del = d * c; h *= del;
      if (Math.abs(del - 1) < 1e-14) break;
    }
    return h;
  }

  // Regularized incomplete beta I_x(a, b) = P(Beta(a, b) ≤ x).
  function betaCdf(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const front = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lbeta(a, b));
    return x < (a + 1) / (a + b + 2) ? (front * betacf(x, a, b)) / a : 1 - (front * betacf(1 - x, b, a)) / b;
  }

  function betaQuantile(p, a, b) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; betaCdf(mid, a, b) < p ? (lo = mid) : (hi = mid); }
    return (lo + hi) / 2;
  }

  // ---------- Example 1: a test for a rare condition ----------
  // prev = P(H) prior, sens = P(+ | H), fpr = P(+ | not H).
  function diagnostic(prev, sens, fpr, N = 100000) {
    const pos = sens * prev + fpr * (1 - prev);              // law of total probability
    const ppv = (sens * prev) / pos;                         // Bayes: P(H | +)
    const npv = ((1 - fpr) * (1 - prev)) / (1 - pos);        // P(not H | −)
    const tp = N * prev * sens, fn = N * prev * (1 - sens), fp = N * (1 - prev) * fpr, tn = N * (1 - prev) * (1 - fpr);
    // k independent positive tests in a row: posterior odds = prior odds · LR⁺ᵏ, LR⁺ = sens / fpr.
    const lr = sens / fpr;
    const seq = [];
    let odds = prev / (1 - prev);
    for (let k = 0; k <= 5; k++) { seq.push({ k, post: odds / (1 + odds) }); odds *= lr; }
    return { pos, ppv, npv, tp, fn, fp, tn, N, lr, seq };
  }

  // ---------- Example 2: Beta prior × Binomial likelihood ----------
  const PRIORS = [
    { id: "uniform", label: "Uniform Beta(1, 1): no preference", a: 1, b: 1 },
    { id: "jeffreys", label: "Jeffreys Beta(½, ½): reference prior", a: 0.5, b: 0.5 },
    { id: "informed", label: "Informative Beta(4, 16): past data say θ ≈ 0.2", a: 4, b: 16 },
    { id: "sceptic", label: "Strong Beta(20, 80): very sure θ ≈ 0.2", a: 20, b: 80 },
    { id: "wrong", label: "Confident and wrong Beta(40, 10): θ ≈ 0.8", a: 40, b: 10 },
  ];

  function posterior(a, b, k, n) {
    const A = a + k, B = b + n - k;
    const w = (a + b) / (a + b + n); // weight of the prior mean in the posterior mean
    return {
      A, B,
      priorMean: a / (a + b),
      mle: n ? k / n : NaN,
      mean: A / (A + B),
      w,
      mode: A > 1 && B > 1 ? (A - 1) / (A + B - 2) : NaN,
      sd: Math.sqrt((A * B) / ((A + B) ** 2 * (A + B + 1))),
      lo: betaQuantile(0.025, A, B),
      hi: betaQuantile(0.975, A, B),
      pAbove: (t) => 1 - betaCdf(t, A, B),
      predNext: A / (A + B), // posterior predictive P(next trial is a success)
    };
  }

  // Frequentist 95% intervals for comparison.
  function wald(k, n) { const p = k / n, h = 1.96 * Math.sqrt((p * (1 - p)) / n); return [Math.max(0, p - h), Math.min(1, p + h)]; }
  function wilson(k, n) {
    const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = (p + (z * z) / (2 * n)) / d;
    const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
    return [c - h, c + h];
  }

  // Normalized binomial likelihood as a function of θ: it is the Beta(k+1, n−k+1) density.
  const likelihoodDensity = (theta, k, n) => betaPdf(theta, k + 1, n - k + 1);

  // ---------- Example 3: the Caesar key as an unknown parameter ----------
  // Hypotheses k = 0..25, plaintext letter i is written as (i + k) mod 26 (Lab 3).
  // Likelihood of the ciphertext letters c_1..c_m given k: Π REF[(c_t − k) mod 26].
  function caesarPosterior(codes, ref, prior) {
    const logp = prior.map((p) => Math.log(p));
    for (const c of codes) for (let k = 0; k < 26; k++) logp[k] += Math.log(ref[(c - k + 26) % 26]);
    const mx = Math.max(...logp);
    const w = logp.map((l) => Math.exp(l - mx));
    const z = w.reduce((s, v) => s + v, 0);
    return w.map((v) => v / z);
  }

  root.Lab8Bayes = { lgamma, betaPdf, betaCdf, betaQuantile, diagnostic, PRIORS, posterior, wald, wilson, likelihoodDensity, caesarPosterior };
})(window);
