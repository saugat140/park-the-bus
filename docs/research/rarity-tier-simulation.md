# Rarity tier simulation

Supports [ADR 0007](../adr/0007-observed-rarity.md) (issue #120). The numbers come from `tools/simulation/rarity-tiers.mjs`, which is offline and seeded. It never reads the database and changes no live score.

**This is a model, not measured play.** It assumes a prompt with 300 valid answers, picks that follow a Zipf curve, a fame rating that is wrong by one step a quarter of the time, and one answer per session. Real prompts may have a flatter or a steeper curve, so the second run below changes both.

Regenerate:

```
node tools/simulation/rarity-tiers.mjs
node tools/simulation/rarity-tiers.mjs --zipf 0.7 --fame-noise 0.4 --plays 1000,5000,10000
```

How to read the columns: "true tier" is the tier the rank rule would give with perfect knowledge of the play. "Plays on a tier that differs" is the share of all plays that land on an answer in a different tier from its true tier, which is what players feel. "Answers whose tier changes between two samples" runs the same method on two independent sets of plays and counts answers that moved, which is the noise a threshold has to beat.

## Default run: Zipf exponent 1, fame wrong 25% of the time

300 valid answers, picks follow 1/rank^1, fame wrong by one step 25% of the time, prior strength 20, 20 runs per cell (seeded).

The most common answer has 16% of all plays; the top 10 answers have 47%.

### Fame only (observed rarity off)

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 100 | 35% / 24% / 18% / 13% / 0% / 10% | 6 / 21 / 52 / 89 / 0 / 131 | 33.2 | 66% | 0% |
| 300 | 35% / 24% / 19% / 13% / 0% / 10% | 7 / 20 / 53 / 92 / 0 / 128 | 33.2 | 70% | 0% |
| 1,000 | 35% / 24% / 18% / 13% / 0% / 10% | 7 / 20 / 53 / 89 / 0 / 130 | 33.2 | 70% | 0% |
| 3,000 | 34% / 25% / 18% / 13% / 0% / 10% | 7 / 20 / 52 / 92 / 0 / 130 | 33.5 | 70% | 0% |
| 5,000 | 34% / 25% / 18% / 13% / 0% / 10% | 7 / 21 / 50 / 92 / 0 / 130 | 33.5 | 67% | 0% |
| 10,000 | 37% / 22% / 18% / 13% / 0% / 10% | 7 / 20 / 51 / 90 / 0 / 132 | 33.2 | 66% | 0% |
| 30,000 | 37% / 23% / 18% / 13% / 0% / 10% | 7 / 20 / 53 / 91 / 0 / 129 | 33.0 | 68% | 0% |

### Current: (1 - share) x 100, blended with fame

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 100 | 0% / 0% / 0% / 27% / 64% / 9% | 0 / 0 / 0 / 3 / 176 / 121 | 76.4 | 89% | 6% |
| 300 | 0% / 0% / 0% / 11% / 81% / 8% | 0 / 0 / 0 / 1 / 198 / 101 | 79.3 | 87% | 14% |
| 1,000 | 0% / 0% / 0% / 0% / 95% / 5% | 0 / 0 / 0 / 0 / 237 / 63 | 80.9 | 84% | 21% |
| 3,000 | 0% / 0% / 0% / 0% / 99% / 1% | 0 / 0 / 0 / 0 / 285 / 15 | 80.2 | 81% | 9% |
| 5,000 | 0% / 0% / 0% / 0% / 100% / 0% | 0 / 0 / 0 / 0 / 295 / 5 | 80.1 | 80% | 3% |
| 10,000 | 0% / 0% / 0% / 0% / 100% / 0% | 0 / 0 / 0 / 0 / 300 / 0 | 80.0 | 80% | 0% |
| 30,000 | 0% / 0% / 0% / 0% / 100% / 0% | 0 / 0 / 0 / 0 / 300 / 0 | 80.0 | 80% | 0% |

### Rank by play share, blended with fame

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 100 | 24% / 16% / 15% / 5% / 29% / 9% | 2 / 6 / 20 / 26 / 125 / 121 | 47.7 | 49% | 24% |
| 300 | 21% / 19% / 18% / 20% / 15% / 8% | 2 / 6 / 20 / 82 / 90 / 101 | 44.3 | 36% | 41% |
| 1,000 | 20% / 20% / 19% / 17% / 20% / 5% | 2 / 5 / 17 / 53 / 160 / 63 | 44.2 | 25% | 41% |
| 3,000 | 20% / 20% / 20% / 19% / 20% / 1% | 2 / 5 / 18 / 61 / 200 / 15 | 42.4 | 15% | 25% |
| 5,000 | 21% / 18% / 20% / 20% / 20% / 0% | 2 / 5 / 17 / 62 / 209 / 5 | 42.2 | 10% | 16% |
| 10,000 | 21% / 19% / 20% / 20% / 20% / 0% | 2 / 5 / 18 / 62 / 214 / 0 | 42.0 | 9% | 9% |
| 30,000 | 21% / 20% / 20% / 20% / 20% / 0% | 2 / 5 / 18 / 61 / 215 / 0 | 41.9 | 7% | 5% |

### Rank, blended, at most one tier from fame

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 100 | 24% / 19% / 20% / 16% / 11% / 9% | 2 / 8 / 28 / 54 / 87 / 121 | 42.1 | 35% | 19% |
| 300 | 21% / 22% / 21% / 18% / 10% / 8% | 2 / 8 / 27 / 74 / 89 / 101 | 41.5 | 29% | 30% |
| 1,000 | 20% / 23% / 20% / 18% / 15% / 5% | 2 / 8 / 23 / 64 / 140 / 63 | 41.6 | 24% | 32% |
| 3,000 | 20% / 23% / 20% / 19% / 18% / 1% | 2 / 7 / 22 / 66 / 188 / 15 | 40.8 | 17% | 17% |
| 5,000 | 21% / 21% / 20% / 18% / 19% / 0% | 2 / 7 / 23 / 65 / 199 / 5 | 40.6 | 13% | 10% |
| 10,000 | 21% / 22% / 20% / 18% / 19% / 0% | 2 / 7 / 23 / 63 / 205 / 0 | 40.6 | 14% | 6% |
| 30,000 | 21% / 22% / 20% / 19% / 19% / 0% | 2 / 7 / 22 / 64 / 206 / 0 | 40.8 | 12% | 4% |


## Sensitivity: flatter curve (exponent 0.7), fame wrong 40% of the time

300 valid answers, picks follow 1/rank^0.7, fame wrong by one step 40% of the time, prior strength 20, 20 runs per cell (seeded).

The most common answer has 6% of all plays; the top 10 answers have 25%.

### Fame only (observed rarity off)

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 1,000 | 19% / 19% / 22% / 20% / 0% / 20% | 8 / 21 / 54 / 90 / 0 / 127 | 46.4 | 50% | 0% |
| 5,000 | 17% / 21% / 20% / 22% / 0% / 20% | 7 / 22 / 50 / 95 / 0 / 125 | 46.8 | 50% | 0% |
| 10,000 | 19% / 18% / 21% / 21% / 0% / 20% | 8 / 22 / 50 / 93 / 0 / 127 | 46.7 | 49% | 0% |

### Current: (1 - share) x 100, blended with fame

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 1,000 | 0% / 0% / 0% / 0% / 96% / 4% | 0 / 0 / 0 / 0 / 272 / 28 | 80.8 | 84% | 15% |
| 5,000 | 0% / 0% / 0% / 0% / 100% / 0% | 0 / 0 / 0 / 0 / 300 / 0 | 80.0 | 80% | 0% |
| 10,000 | 0% / 0% / 0% / 0% / 100% / 0% | 0 / 0 / 0 / 0 / 300 / 0 | 80.0 | 80% | 0% |

### Rank by play share, blended with fame

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 1,000 | 20% / 19% / 19% / 16% / 23% / 4% | 6 / 22 / 51 / 68 / 125 / 28 | 45.2 | 40% | 58% |
| 5,000 | 19% / 20% / 19% / 19% / 22% / 0% | 6 / 21 / 47 / 85 / 141 / 0 | 42.8 | 21% | 36% |
| 10,000 | 20% / 20% / 20% / 19% / 21% / 0% | 6 / 22 / 48 / 85 / 140 / 0 | 42.4 | 15% | 28% |

### Rank, blended, at most one tier from fame

| Plays on the prompt | Share of plays per tier (1..6) | Answers per tier (1..6) | Points per play | Plays on a tier that differs from the true tier | Answers whose tier changes between two samples |
|---|---|---|---|---|---|
| 1,000 | 19% / 19% / 19% / 14% / 25% / 4% | 6 / 20 / 47 / 52 / 146 / 28 | 45.7 | 33% | 41% |
| 5,000 | 19% / 20% / 20% / 14% / 27% / 0% | 6 / 21 / 47 / 59 / 167 / 0 | 43.8 | 18% | 19% |
| 10,000 | 20% / 20% / 20% / 15% / 26% / 0% | 6 / 21 / 48 / 61 / 164 / 0 | 43.4 | 14% | 15% |

