// Lab 7: the bivariate datasets (X, F). Every dataset is delivered as RAW records [x, f, ...]:
// the contingency table is then built by counting them (chisq.js → crosstab), never typed in by hand.
(function (root) {
  const Chi = root.Lab7Chi || (typeof require !== "undefined" ? require("./chisq.js") : null);

  // Expand a published table of counts into individual records, in a shuffled (seeded) order,
  // so that the dataset looks like what one actually collects: one row per observed unit.
  function fromCounts(xs, fs, counts, extra = []) {
    const recs = [];
    xs.forEach((x, i) => fs.forEach((f, j) => { for (let k = 0; k < counts[i][j]; k++) recs.push([x, f, ...extra]); }));
    return recs;
  }
  const shuffled = (recs, seed = 7) => Chi.shuffle(recs, Chi.rng(seed));

  // ---- Simulated cyber incidents ------------------------------------------------------------------
  // X = attack vector, F = outcome. With dependence λ ∈ [0, 1]:
  //   P(F | X = x) = (1 − λ)·BASE + λ·SPECIFIC[x]
  // λ = 0 gives independence BY CONSTRUCTION (the same outcome distribution for every vector).
  const ATTACKS = ["Phishing", "Malware", "Brute force", "SQL injection"];
  const ATTACK_P = [0.4, 0.25, 0.2, 0.15];
  const OUTCOMES = ["Blocked", "Detected late", "Breach"];
  const BASE = [0.6, 0.3, 0.1];
  const SPECIFIC = [
    [0.3, 0.4, 0.3],   // phishing: users click, many breaches
    [0.6, 0.35, 0.05], // malware: antivirus catches most
    [0.9, 0.08, 0.02], // brute force: rate limiting / lockout
    [0.4, 0.3, 0.3],   // SQL injection: unpatched web apps
  ];
  function outcomeProbs(i, lambda) { return BASE.map((b, j) => (1 - lambda) * b + lambda * SPECIFIC[i][j]); }

  function simulateIncidents(n, lambda, seed) {
    const rand = Chi.rng(seed), recs = [];
    const P = ATTACKS.map((_, i) => outcomeProbs(i, lambda));
    for (let t = 0; t < n; t++) {
      const i = Chi.draw(ATTACK_P, rand());
      const j = Chi.draw(P[i], rand());
      recs.push([ATTACKS[i], OUTCOMES[j]]);
    }
    return recs;
  }

  // ---- Real datasets ------------------------------------------------------------------------------
  const BERKELEY = { // UC Berkeley graduate admissions, fall 1973, six largest departments: [admitted, rejected]
    A: { Men: [512, 313], Women: [89, 19] },
    B: { Men: [353, 207], Women: [17, 8] },
    C: { Men: [120, 205], Women: [202, 391] },
    D: { Men: [138, 279], Women: [131, 244] },
    E: { Men: [53, 138], Women: [94, 299] },
    F: { Men: [22, 351], Women: [24, 317] },
  };
  function berkeleyRecords() {
    const recs = [];
    for (const [dept, g] of Object.entries(BERKELEY))
      recs.push(...fromCounts(["Men", "Women"], ["Admitted", "Rejected"], [g.Men, g.Women], [dept]));
    return shuffled(recs, 1973);
  }

  const DATASETS = [
    {
      id: "cyber", label: "Cyber incidents (simulated): attack vector × outcome",
      xName: "Attack vector", fName: "Outcome", xLevels: ATTACKS, fLevels: OUTCOMES, simulated: true,
      source: "Simulated: n incidents, attack vector drawn with probabilities 40/25/20/15 %, outcome drawn from (1 − λ)·BASE + λ·SPECIFIC[vector]. λ = 0 means independent by construction.",
      make: ({ n = 600, lambda = 0.3, seed = 42 } = {}) => simulateIncidents(n, lambda, seed),
    },
    {
      id: "titanic", label: "Titanic: class × survival",
      xName: "Class", fName: "Survived", xLevels: ["1st", "2nd", "3rd", "Crew"], fLevels: ["Yes", "No"],
      source: "The 2201 people aboard the RMS Titanic (Dawson, 1995, J. Statistics Education 3(3); R dataset Titanic, summed over sex and age).",
      make: () => shuffled(fromCounts(["1st", "2nd", "3rd", "Crew"], ["Yes", "No"], [[203, 122], [118, 167], [178, 528], [212, 673]]), 1912),
    },
    {
      id: "haireye", label: "Hair colour × eye colour",
      xName: "Hair colour", fName: "Eye colour", xLevels: ["Black", "Brown", "Red", "Blond"], fLevels: ["Brown", "Blue", "Hazel", "Green"],
      source: "592 statistics students at the University of Delaware (Snee, 1974, The American Statistician 28(1); R dataset HairEyeColor, summed over sex).",
      make: () => shuffled(fromCounts(["Black", "Brown", "Red", "Blond"], ["Brown", "Blue", "Hazel", "Green"],
        [[68, 20, 15, 5], [119, 84, 54, 29], [26, 17, 14, 14], [7, 94, 10, 16]]), 1974),
    },
    {
      id: "berkeley", label: "UC Berkeley admissions 1973: gender × decision",
      xName: "Gender", fName: "Decision", xLevels: ["Men", "Women"], fLevels: ["Admitted", "Rejected"], third: "Department",
      source: "4526 applications to the six largest graduate departments of UC Berkeley, fall 1973 (Bickel, Hammel & O'Connell, 1975, Science 187; R dataset UCBAdmissions). Each record also carries the department.",
      make: berkeleyRecords,
    },
    {
      id: "custom", label: "Your own data (paste or upload a CSV)", custom: true,
      xName: "X", fName: "F",
      source: "Any CSV / TSV / semicolon-separated file with one row per observation; choose which two columns play the roles of X and F.",
    },
  ];

  const SAMPLE_CSV = `os,infected
Windows,yes
Linux,no
Windows,no
macOS,no
Windows,yes
Linux,no
Windows,no
macOS,yes
Linux,no
Windows,yes
Windows,no
macOS,no
Linux,yes
Windows,yes
macOS,no
Linux,no
Windows,no
Windows,yes
Linux,no
macOS,no`;

  root.Lab7Data = { DATASETS, BERKELEY, ATTACKS, ATTACK_P, OUTCOMES, BASE, SPECIFIC, outcomeProbs, simulateIncidents, fromCounts, SAMPLE_CSV };
  if (typeof module !== "undefined") module.exports = root.Lab7Data;
})(typeof globalThis !== "undefined" ? globalThis : this);
