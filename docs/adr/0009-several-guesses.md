# ADR 0009: Several guesses per prompt

Status: proposed, 2027-01-01. Issue #122. Amends the "one attempt" part of [ADR 0004](0004-answer-judging.md).

## Context

Today the first judged guess ends a prompt. The answer endpoint writes one `submissions` row, unique per date, prompt and session, and every later call gets a 409 with the finished result. A wrong guess therefore ends the prompt with 0 points. That is harsh when the answer list may be the thing that is wrong, and a typo that the matcher cannot recover costs the whole prompt.

"Did you mean" choices already do not end a prompt: several plausible matches return choices and no row is written.

More guesses change how players answer, and with that the same-answer shares and the observed rarity ([ADR 0007](0007-observed-rarity.md)). Observed rarity is off since #119 and there is no real play data yet, so now is the cheap time to change the rule.

## Decision

A player gets up to three guesses per prompt, inside the same timer. Each point below is a proposal for the developer to accept or change.

1. **A wrong guess costs no points.** The cost is the cap and the running clock. A points penalty would mix luck or speed into a score that is meant to measure how rare the answer is.
2. **Three guesses.** The third wrong guess ends the prompt with 0 points. The number is the setting `Game:MaxAttempts` (default 3). It fits the 25 second timer and the rate limit (60 requests a minute per session, per API copy).
3. **The first correct guess ends the prompt at once** and is scored. There is no second chance to look for a rarer answer, so extra guesses cannot be used to shop for points.
4. **"Did you mean" stays free.** A response with choices uses no attempt. Picking a name from it is one guess.
5. **Repeating a guess does not use an attempt.** A guess whose normalized text equals one already judged for this session and prompt is answered from the record. This covers a lost response on a poor connection, and typing the same wrong name twice. It uses the normalize function that matching already uses.
6. **One timer.** The timer does not reset on a guess. A prompt ends at the deadline, at a correct guess, or at the cap. A guess after the deadline is a timeout, as today.
7. **Blank input is not a guess.** It uses no attempt.
8. **Data.** `submissions` stays as it is: one scored result per session per prompt, so rarity counts, the same-answer share, the reveal, reports and re-scoring keep working. A new `attempts` table holds one row per judged guess: date, prompt, session, attempt number, typed text, matched entity, and outcome, unique per attempt number. An accepted "missing answer" report can then re-score a session from the earlier guess that would have been correct (#58); today only the last typed text is kept.
9. **API contract.** The start response gains `maxAttempts` and `attemptsUsed`, so a refresh keeps the count: the server is the only source of truth. An incorrect answer gains `attemptsLeft`. While `attemptsLeft` is above 0 the response carries **no answer list and no reveal**, so nothing leaks before the prompt is finished for that session. A finished prompt returns what it returns today, and later calls still get the 409 with the finished result.
10. **Concurrency.** Two requests for one session and prompt must not both write a result. The implementation serializes per (session, prompt) on the `prompt_starts` row, and a unique violation on `submissions` becomes the finished response and not a 500. Today the check and the insert are separate.
11. **Rate limits.** The worst case for one prompt is a start, three guesses, and a few "Did you mean" calls: about 6 requests, so a full game is up to about 36 requests, against 18. The proxy limit (300 a minute per address, burst 30) still allows about 8 worst-case games a minute per address. The README and ADR 0006 figures change when this is built.
12. **Effect on rarity.** Players who get more guesses land on less obvious answers more often, so shares and tiers will shift compared with one guess. The shift is a reason to decide this now, before any observed data exists.

## Alternatives

- **Keep one guess.** Simple, and the game stays short. Rejected because the typo and the wrong-list cases end a prompt with nothing, and the issue asks for a fix before data accumulates.
- **A points penalty per wrong guess.** Rejected: it rewards luck and speed, not rare knowledge, and it needs a penalty table that is another thing to balance.
- **Unlimited guesses until the timer ends.** Rejected: a player could type every name they know and the rate limit becomes the only brake. A cap keeps each prompt short and the requests bounded.
- **Let a correct guess be replaced by a later, rarer one.** Rejected: it turns the prompt into a search for points and pays players who try every answer.
- **Store only the last guess.** Rejected: a missing-answer report could not re-score a session whose earlier guess was the right one.

## Consequences

- The answer endpoint, `submissions` handling and the game screen change. That is the work of two later issues: the attempts table and API, then the game screen with the updated end-to-end test, load-test numbers and docs. Neither is part of this ADR, which changes no code and no live behaviour.
- The attempts table keeps typed text for every guess. It is attached to a random session id, with no account, as `submissions.raw_input` is today. A retention rule is not decided here.
- `docs/adr/0004-answer-judging.md` stays accepted. This ADR replaces only its one-attempt rule.
- Tests needed: the cap, free "Did you mean", a repeated guess, a late guess, two requests at once, a reveal that does not appear while attempts remain, and a refresh that keeps the count.

## Open

- **Three guesses or another number.** The setting makes this a configuration change, but the end-to-end test and the screen copy assume the default.
- **Feedback on a wrong guess.** The sequence from #148 plays once, when a prompt ends. Whether each wrong guess gets its own short reaction is a design choice for the game-screen issue.
- **How long to keep typed text.** Decide before staging holds real players.
