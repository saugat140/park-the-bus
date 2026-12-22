# ADR 0008: Football theme replaces the bus theme

Status: proposed, 2026-12-21. Issue #124.

(ADR 0007 is reserved for the observed-rarity plan, #120.)

## Context

The screens use a bus-route theme: "Stop 01 / 06", "Distance", "Board the next stop", a route line on the home page. It came from the product name, not from anything the player does. The player names footballers and clubs, so the theme says nothing about the game, and the name itself is under review (#60).

Review of the screens has these current problems:

- The play screen is plain, with small spaced-out capital labels in several type styles.
- A "Start stop" screen sits between prompts.
- Some copy is written for developers ("The timer starts on the server").
- The home page route line overlaps text on a phone.
- Bus words appear in the play, results, home, how-to-play and FAQ screens, in the share card, and in the end-to-end test.

The rarity tiers in `rarity_tiers` will need to be renamed to match "clearance" type action that a low-block/park the bus defence generally performs.

## Decision

Move to a match theme. The story: **you lead 1 to 0 and must defend the lead.**

- Each prompt is an attack on your goal. A correct answer clears it. The rarer the answer, the further the clearance. A 100-point answer is a counter-attack and scores.
- A miss or a timeout concedes a shot on your defence.
- **There is no scoreline and no score besides points.** Each answer earns points from its tier (`rarity_tiers`, #56), and that is the only score. A goal is not counted anywhere: the top tier (100 points) is shown as a goal in the animation and by its tier name, and that is all. Nothing about answers, timers or tier points changes.
- The tier names will be renamed to fit the clearance idea, with the top tier named for the goal.
- The clearance animation is separate work (#125) and builds on the new layout.

Plain rules for the new copy: one typeface, sentence case, no small spaced-out capital labels, no developer wording, no bus or route words, no crests, kits or photos.

## Alternatives

- **Keep the bus theme and only fix the layout.** Cheapest, but the theme stays unrelated to the game, and the name decision (#60) may drop the bus anyway.
- **Rename only (stops become prompts, distance becomes points).** Removes the mismatch without a concept. Rejected: it fixes words, not the dull play screen.
- **Decide name (#60) before any theme work.** The concept above works under either name, since it does not mention a bus.

## Consequences

- Most of the work is web: copy and styling in `web/app` and `web/components`, `buildShareText` in `web/lib/share.ts`, and the end-to-end test text.
- Renaming the tiers changes `rarity_tiers.display_name` in the database, so it is its own pull request with a SQL change and updated tests (the old names appear in the SQL, API and web tests, and the share card). The tier numbers and points do not change, and neither does scoring or the API contract.
- The share card format changes, so `share.test.ts`, `ResultsScreen.test.tsx` and the Playwright test change with it. The card stays spoiler-free.
- Work splits into separate pull requests, in this order:
  1. This ADR.
  2. Copy and flow: remove the "Start stop" screen, rewrite developer-sounding copy, replace bus words, fix the home page overlap.
  3. Tier rename: new display names in `rarity_tiers` and every test and screen that shows them. The names are chosen by the developer before this step.
  4. Visual restyle: pitch background on the play screen, one typeface, sentence case.
  5. Share card in the new theme.
- #125 (clearance animation) starts after step 4.

## Open items

- **The new tier names** (decide before step 3). Six names that fit clearances, one per tier from the common end to the rare end, with the points unchanged.
- **Page copy for "Park the Bus" versus "Low Block"** until #60 is decided (decide before step 2): the home page headline and the share card title carry the name, so they stay one string.
