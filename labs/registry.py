"""Registry of course labs.

To add a lab, append an entry here and create the template
``labs/templates/labs/<slug>.html``.
"""

LABS = [
    {
        "slug": "lab1",
        "title": "Lab 1",
        "subtitle": "HMWK 1 — Public-key cryptography",
        "description": "Compute G, 2G, …, kG, "
        "print the toy public key, then explore the statistics of the results.",
    },
    {
        "slug": "lab2",
        "title": "Lab 2",
        "subtitle": "HMWK 2 — From wallet seed to Ethereum address",
        "description": "BIP-39, BIP-32/44, secp256k1, Keccak-256 and EIP-55: the full wallet "
        "pipeline step by step, its history and its statistical properties.",
    },
    {
        "slug": "lab3",
        "title": "Lab 3",
        "subtitle": "HMWK 3 — Toy curve encryption vs the Caesar cipher",
        "description": "EC-ElGamal on the toy secp256k1-style curve of Lab 1: "
        "encrypt and decrypt a message, compare it with the Caesar cipher, then break Caesar with letter statistics.",
    },
    {
        "slug": "lab4",
        "title": "Lab 4",
        "subtitle": "HMWK 4 — Random walks, LLN and CLT",
        "description": "n systems and m attackers: simulate Bernoulli and Rademacher penetration scores "
        "and compare S_n, S_n/n and S_n/√n against the Law of Large Numbers and the Central Limit Theorem.",
    },
    {
        "slug": "lab5",
        "title": "Lab 5",
        "subtitle": "HMWK 5 — Welford’s recurrences, sampling mean and variance",
        "description": "Derive and code Welford’s online formulas for the sum of squares and the variance, then use them on "
        "m hackers scoring 0–10 on n systems to compare the averages of x̄ and s² with μ and σ².",
    },
    {
        "slug": "lab6",
        "title": "Lab 6",
        "subtitle": "HMWK 6 — Riemann vs Lebesgue integration, the normal CDF",
        "description": "Approximate integrals by partitioning the domain (Riemann) or the range (Lebesgue), up to the Dirichlet "
        "and Thomae functions; then compute Φ(x) numerically and see why Liouville's theorem makes erf necessary.",
    },
    {
        "slug": "lab7",
        "title": "Lab 7",
        "subtitle": "HMWK 7 — Statistical independence and the χ² test",
        "description": "From raw bivariate records (X, F) to the contingency table, marginal and conditional frequencies, expected "
        "frequencies under independence, Pearson's χ² and its p-value; then association versus causality and Simpson's paradox.",
    },
    {
        "slug": "lab8",
        "title": "Lab 8",
        "subtitle": "HMWK 8 — Modes of convergence, √n, and Bayesian updating",
        "description": "Almost sure, in probability, L² and in distribution: definitions, counterexamples simulated path by path, their role in the LLN "
        "and the CLT, and why √n comes from the additivity of variance; then prior × likelihood = posterior on alarms, Beta–Binomial and Caesar keys.",
    },
    {
        "slug": "lab9",
        "title": "Lab 9",
        "subtitle": "HMWK 9 — Correlation, the two regression lines, and independence",
        "description": "Covariance and Pearson's r, the least-squares problem solved for a and b, both regression lines on any dataset with the check that r is "
        "the geometric mean of the two regression coefficients; then the proof that independence implies uncorrelation, and why the converse fails.",
    },
    {
        "slug": "lab10",
        "title": "Lab 10",
        "subtitle": "HMWK 10 — The Poisson process, and R² of the least-squares parabola",
        "description": "Simulate a Poisson process three ways (Bernoulli slots, exponential gaps, sorted uniforms), compare interarrival and arrival times with "
        "Exp(λ) and Erlang(k, λ) and prove both laws; then fit a parabola instead of a line and show that R² ≥ r², with equality iff the fitted curvature is zero.",
    },
]


def get_lab(slug):
    return next((lab for lab in LABS if lab["slug"] == slug), None)
