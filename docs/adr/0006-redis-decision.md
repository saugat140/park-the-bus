# ADR 0006: Redis

Status: proposed, 2026-12-17. Issue #96.

## Context

Two or more API copies run behind the proxy (#92). Anything held in one copy's memory is then per copy. Redis would give the copies one shared memory, at the price of another service to run, patch, and pay for. AGENTS.md section 11 allows it only after a load test shows the need, and only as an optional layer: PostgreSQL stays the source of truth and the game must work with Redis down.

The learning guide (section 5b) lists three places Redis could help. This ADR measures each one with the load tests from #59 and #95, run on a laptop with k6 sharing the machine. The numbers show behaviour, not the capacity of the production server.

## Measurements

| Possible use | What was measured | Result |
|---|---|---|
| Shared rate limit | One session sent 300 start requests a minute for 50 s (`tools/loadtest/ratelimit.js`) with the limit at 60 per 60 s | One API copy accepted **60**. Two copies accepted **120**. Each copy counts on its own, so N copies allow N times the limit. |
| Cache of today's puzzle | `GET /puzzles/today` inside the rush runs. 500 players across 00:00 UTC; 1,500 players in 30 s (about 600 requests a second); both through two API copies. | p95 22 ms and 41 ms, no errors. After the pool cap (#95), 4,000 players in 20 s: 0 errors, p95 1.08 s, with k6 competing for the same CPU. The first thing to run out was database connections, not the puzzle query. |
| Same-answer counters | The answer endpoint runs inside the same scenarios. | No separate measurement. The answer path never failed or became the slowest part in any run that stayed under the pool limit. |
| Run the nightly job once | Done with a PostgreSQL advisory lock (#89). | Redis not needed. |

What the measurements do not show: the cost of `GET /puzzles/today` or the same-answer query on their own. The load tests measure whole games.

## Decision

Do not add Redis now.

- **Rate limits** are the only measured problem, and Redis is not the cheapest fix. A limit at the edge, in the proxy, sits in front of every API copy, so N copies do not multiply it. It needs no new service. The limit that matters for abuse is per IP, and the API cannot see the real IP until it trusts the proxy's forwarded address (step 2, its own issue). A per-session limit enforced in the API is a courtesy; the real guard against repeated answers is the one-submission-per-session-per-prompt rule in PostgreSQL, which holds across any number of copies.
- **Today's puzzle** is served from PostgreSQL in a few milliseconds at the loads measured. ADR 0005 already puts a CDN in front, which caches `GET /puzzles/today` until the UTC date changes. That does the job of a shared puzzle cache.
- **Same-answer counters** stay a PostgreSQL query. Nothing measured says it is slow.

If Redis is added later, these rules apply: it never holds timers, submissions, scores, or answer lists; everything in it can be rebuilt from PostgreSQL; the API starts and plays with Redis down, only slower; `/health/ready` does not depend on it; the connection string is `ConnectionStrings__Redis`, and the library's license is checked first.

## Alternatives

- **Redis-backed rate limiter now.** Keeps the limit exact per session across copies. Costs a new container, a new package with its license to check, a failure mode to test (limiter down: fail open or closed), and does not solve the missing real IP, which is the part that matters for abuse. Rejected for now.
- **Redis for puzzle cache and counters.** Nothing measured needs it. Rejected for now.
- **In-process cache only.** Fine for a small puzzle read, but each copy has its own, so a mid-day fix to a prompt takes until expiry on the others. Not needed until the puzzle is cached at all.

## Consequences

- #94 is done with a proxy limit plus, in its own issue, forwarded-header trust in the API. The API's per-session limit stays as a second guard and is allowed to multiply by the number of copies.
- No new service in `docker-compose.yml`, in ADR 0005's server plan, or in CI.
- The platform cost stays at the single server.

## Revisit when

- The cached or uncached `GET /puzzles/today` p95 exceeds its budget in a run that stays under the pool cap, on the production-sized server.
- Abuse shows up that an edge IP limit cannot stop, for example many sessions behind one address.
- The API grows beyond a handful of copies and per-copy limits stop being close enough.
- A feature needs shared fast state, such as live counters.

## Open items

- Edge limit numbers per IP: set in #94 to 300 requests a minute with a burst of 30 (`EDGE_RATE_PER_MINUTE`, `EDGE_BURST`), measured at 281 accepted in 50 s with one and with two API copies. Revisit with real traffic in the beta, when shared addresses (schools, offices) show up in the logs.
- Whether Cloudflare's free plan allows the cache rule ADR 0005 expects.
