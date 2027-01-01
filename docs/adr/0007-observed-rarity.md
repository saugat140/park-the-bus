# ADR 0007: When and how to switch on observed rarity

Status: proposed, 2027-01-01. Issue #120. Builds on #119.

## Context

Rarity decides the points. The database tiers are 10, 20, 40, 60, 80 and 100 points. Today the tier of an answer comes from the curated fame rating (#21). A nightly job also counts how many players gave each answer and can blend that into the tier. Since #119 the blend is recorded but not used (`Game:UseObservedRarity` is off), and the tiers of the puzzle for the current UTC date never change.

Two things are wrong with switching the blend on as it is:

- **The formula puts almost everything in one tier.** Observed rarity is `(1 - share) x 100`. On a prompt with 300 valid answers, even the most common answer has a share of about 16%, so every answer scores 84 or more. The simulation in [docs/research/rarity-tier-simulation.md](../research/rarity-tier-simulation.md) shows 95% to 100% of all plays in the 80-point tier from 1,000 plays on, and an average of 80 points a play, against 33 for fame alone.
- **Few players make the counts noise.** With a few hundred plays, an answer given once or twice flips between tiers from one sample to the next.

The simulation is a model, not measured play: 300 answers, Zipf-shaped picks, a fame rating that is wrong by one step a quarter of the time. Its second run (flatter curve, fame wrong 40%) is in the same document. Re-run it with real prompt counts when there are any.

## Decision

Observed data stays off until a prompt has enough plays, and then it only moves an answer a little. This is the proposal, for the developer to accept or change:

1. **Recalibrate between uses, never during one.** A prompt's tiers are fixed for its puzzle date (#119). Observed data can only change tiers for a prompt that is not in today's puzzle, so the next use of a prompt gets the new tiers. A prompt is not reused within 90 days, so the data has time to build.
2. **Switch on per prompt, above a minimum.** A prompt uses observed rarity only when it has at least `Game:ObservedRarityMinSessions` distinct daily sessions with a correct answer. Start at **5,000**. The simulation gives, for the one-tier rule, 17% of answers changing tier between two samples at 3,000 plays, 10% at 5,000, and 6% at 10,000. Below the minimum, the tier stays on the fame prior.
3. **Rank answers inside the prompt, not `(1 - share) x 100`.** Observed rarity is the share of plays that went to more common answers, plus half of the answer's own share. The most common answer is near 0, an answer nobody gave is 100, and each tier then holds about a fifth of the plays. The simulation shows 20% of plays in each of tiers 1 to 5 and an average near 42 points a play.
4. **Shrink toward the fame tier, and allow one tier of movement.** Keep the blend weight `total / (total + RarityPriorStrength)`, then limit the result to one tier above or below the fame tier. A wrong fame rating can then be corrected, but a small sample cannot throw an answer across the scale. This costs accuracy at large samples (12% of plays on a different tier from the true one at 30,000 plays, against 7% without the limit), which is the price of the safety. Revisit the limit once real counts exist.
5. **Count only daily plays.** Archive or practice plays (#126) must not count toward `observed_count` or the minimum. `submissions` needs a way to tell them apart when #126 is built.
6. **Nothing changes until a later issue.** This ADR changes no code, no SQL and no live score.

## Open: the top tier

The rank rule gives a rarity of exactly 100 only to an answer that nobody gave, and tier 6 (100 points, the goal in the animation) starts at exactly 100. From about 5,000 plays the simulation puts 0% of plays in tier 6: every answer has been given at least once. So under this rule the top tier would go to answers that nobody has ever given, which players cannot earn.

Options, for the developer to decide before switching on:

- **Tier 6 stays on the fame prior**, observed data moves answers only among tiers 1 to 5. Simple and predictable. The 100-point tier then means "curated as a specialist answer".
- **Lower the tier 6 minimum** (for example to 95) in `rarity_tiers`, so that a very rare but given answer can reach it. This changes `rarity_tiers` (and the tier names, #143, are chosen separately) and needs its own test for the boundary.

I recommend the first, because the top tier is also the goal animation and should not depend on one lucky sample.

## Alternatives

- **Switch the current blend on.** Rejected: one tier holds almost all plays (see the simulation).
- **Observed rarity from the first play.** Rejected: too noisy at low plays, and a player who sees different points from yesterday for the same answer loses trust in the score.
- **Recalibrate during the puzzle date.** Rejected in #119: points are fixed when the day starts.
- **Keep fame only, forever.** Simple and fair, but the fame rating is a single curator's judgement and a quarter of it may be off by a tier. Observed data is the check, used only when it is trustworthy.
- **Count every play toward the minimum.** Rejected: archive plays (#126) are a different audience and a repeat view of an answer they may have already seen.

## Consequences

- Fair scoring stays deterministic: the tiers used for a date are fixed before it starts, and the same input gives the same points.
- A follow-up issue implements the rule in SQL: a rank-based rarity function, the minimum sessions setting, the one-tier limit, tests for the boundaries and for a prompt below the minimum, and the README. It follows the #119 pattern (setting off by default, frozen today).
- The top tier rule has to be decided first, or the follow-up issue ships with tier 6 on the fame prior.
- #126 must mark archive submissions so the daily count stays clean.
- The simulation model should be replaced by real data as soon as a prompt has a few thousand plays. If real counts disagree (a much flatter curve), the minimum and the one-tier limit are the settings to change, not the rank rule.
