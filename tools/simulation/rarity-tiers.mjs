// Simulation for ADR 0007 (issue #120). Offline only: it never touches the database or
// the game. It compares ways of turning observed answer counts into rarity tiers, on a
// prompt with many valid answers and picks that follow a Zipf curve.
//
//   node tools/simulation/rarity-tiers.mjs                 (markdown report on stdout)
//   node tools/simulation/rarity-tiers.mjs --answers 300 --zipf 1 --fame-noise 0.25 --runs 20
//
// Everything is seeded, so the same flags print the same report.
//
// Model (all assumptions, none measured from real players):
//   - The prompt has N valid answers. Answer i (1 = most common) is picked with
//     probability proportional to 1 / i^zipf.
//   - The curator's fame rating follows the true rank (top 2% fame 5, next 6% fame 4,
//     next 17% fame 3, next 30% fame 2, the rest fame 1), and is wrong by one step with
//     probability fame-noise.
//   - One correct answer per session per prompt, so picks = distinct sessions.
//
// Tiers and points are the database values (db/004_tier_assignment.sql and 001_schema.sql).

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith("--")) pairs.push([arg.slice(2), all[i + 1]]);
    return pairs;
  }, []),
);
const N = Number(args.answers ?? 300);
const ZIPF = Number(args.zipf ?? 1);
const FAME_NOISE = Number(args["fame-noise"] ?? 0.25);
const RUNS = Number(args.runs ?? 20);
const STRENGTH = Number(args.strength ?? 20);
const PLAYS = (args.plays ?? "100,300,1000,3000,5000,10000,30000").split(",").map(Number);

const TIER_MIN = [0, 20, 40, 60, 80, 100]; // tier 1..6, inclusive minimum
const POINTS = [10, 20, 40, 60, 80, 100];
const PRIOR = { 5: 0, 4: 25, 3: 50, 2: 75, 1: 100 };

const tierOf = (rarity) => {
  let tier = 1;
  TIER_MIN.forEach((min, i) => {
    if (rarity >= min) tier = i + 1;
  });
  return tier;
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// True pick probabilities, and the fame rating for each answer.
const weights = Array.from({ length: N }, (_, i) => 1 / Math.pow(i + 1, ZIPF));
const totalWeight = weights.reduce((a, b) => a + b, 0);
const truth = weights.map((w) => w / totalWeight);
const cumulative = truth.reduce((acc, p) => [...acc, (acc.at(-1) ?? 0) + p], []);

function fameFor(rank, random) {
  const q = rank / N;
  let fame = q < 0.02 ? 5 : q < 0.08 ? 4 : q < 0.25 ? 3 : q < 0.55 ? 2 : 1;
  if (random() < FAME_NOISE) fame = Math.min(5, Math.max(1, fame + (random() < 0.5 ? -1 : 1)));
  return fame;
}

function samplePicks(plays, random) {
  const counts = new Array(N).fill(0);
  for (let k = 0; k < plays; k++) {
    const u = random();
    let lo = 0;
    let hi = N - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    counts[lo]++;
  }
  return counts;
}

// Rarity from the share of play that went to MORE common answers, plus half of the
// answer's own share. 0 = everyone gave it or something like it; 100 = nobody did.
function rankRarity(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  return counts.map((c) => {
    const greater = counts.reduce((sum, x) => (x > c ? sum + x : sum), 0);
    return (100 * (greater + 0.5 * c)) / total;
  });
}

const weight = (total) => total / (total + STRENGTH);

const METHODS = {
  "Fame only (observed rarity off)": ({ prior }) => prior.map(tierOf),
  "Current: (1 - share) x 100, blended with fame": ({ counts, prior }) => {
    const total = counts.reduce((a, b) => a + b, 0);
    const w = weight(total);
    return counts.map((c, i) => tierOf((1 - w) * prior[i] + w * (1 - c / total) * 100));
  },
  "Rank by play share, blended with fame": ({ counts, prior }) => {
    const total = counts.reduce((a, b) => a + b, 0);
    const w = weight(total);
    const rank = rankRarity(counts);
    return counts.map((_, i) => tierOf((1 - w) * prior[i] + w * rank[i]));
  },
  "Rank, blended, at most one tier from fame": ({ counts, prior }) => {
    const total = counts.reduce((a, b) => a + b, 0);
    const w = weight(total);
    const rank = rankRarity(counts);
    return counts.map((_, i) => {
      const fameTier = tierOf(prior[i]);
      const moved = tierOf((1 - w) * prior[i] + w * rank[i]);
      return fameTier + Math.max(-1, Math.min(1, moved - fameTier));
    });
  },
};

// The tier a perfect knowledge of the play would give: the rank rule on the true shares.
const trueTiers = rankRarity(truth.map((p) => p * 1e9)).map(tierOf);

function oneRun(plays, seed) {
  const random = rng(seed);
  const prior = Array.from({ length: N }, (_, i) => PRIOR[fameFor(i + 1, random)]);
  const sampleA = samplePicks(plays, random);
  const sampleB = samplePicks(plays, random);
  const out = {};
  for (const [name, method] of Object.entries(METHODS)) {
    const a = method({ counts: sampleA, prior });
    const b = method({ counts: sampleB, prior });
    const mass = new Array(6).fill(0);
    const answers = new Array(6).fill(0);
    let pointsPerPlay = 0;
    let absError = 0;
    let exact = 0;
    let changedAnswers = 0;
    let changedMass = 0;
    a.forEach((tier, i) => {
      mass[tier - 1] += truth[i];
      answers[tier - 1]++;
      pointsPerPlay += truth[i] * POINTS[tier - 1];
      absError += truth[i] * Math.abs(tier - trueTiers[i]);
      if (tier === trueTiers[i]) exact += truth[i];
      if (tier !== b[i]) {
        changedAnswers++;
        changedMass += truth[i];
      }
    });
    out[name] = { mass, answers, pointsPerPlay, absError, exact, changedAnswers: changedAnswers / N, changedMass };
  }
  return out;
}

const pct = (x) => `${(100 * x).toFixed(0)}%`;
const mean = (rows, pick) => rows.reduce((a, r) => a + pick(r), 0) / rows.length;

console.log(`# Rarity tier simulation (ADR 0007, issue #120)\n`);
console.log(
  `${N} valid answers, picks follow 1/rank^${ZIPF}, fame wrong by one step ${pct(FAME_NOISE)} of the time, ` +
    `prior strength ${STRENGTH}, ${RUNS} runs per cell (seeded).\n`,
);
console.log(`The most common answer has ${pct(truth[0])} of all plays; the top 10 answers have ${pct(truth.slice(0, 10).reduce((a, b) => a + b, 0))}.\n`);

const results = {};
for (const plays of PLAYS) {
  const runs = Array.from({ length: RUNS }, (_, r) => oneRun(plays, 1000 * plays + r));
  results[plays] = Object.fromEntries(Object.keys(METHODS).map((name) => [name, runs.map((r) => r[name])]));
}

for (const name of Object.keys(METHODS)) {
  console.log(`## ${name}\n`);
  console.log(
    `| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |`,
  );
  console.log(`|---|---|---|---|---|---|`);
  for (const plays of PLAYS) {
    const rows = results[plays][name];
    const mass = [0, 1, 2, 3, 4, 5].map((t) => pct(mean(rows, (r) => r.mass[t]))).join(" / ");
    const answers = [0, 1, 2, 3, 4, 5].map((t) => mean(rows, (r) => r.answers[t]).toFixed(0)).join(" / ");
    console.log(
      `| ${plays.toLocaleString("en")} | ${mass} | ${answers} | ${mean(rows, (r) => r.pointsPerPlay).toFixed(1)} | ${pct(1 - mean(rows, (r) => r.exact))} | ${pct(mean(rows, (r) => r.changedAnswers))} |`,
    );
  }
  console.log();
}
