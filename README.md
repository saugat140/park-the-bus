# park-the-bus

Park the Bus is a free daily soccer trivia game. Everyone plays the same prompts. Many answers are valid, and a rarer correct answer scores more. The curated database is the source of truth. Wikidata and pageviews are drafting aids only.

A Truepeak Software LLC game. The [purpose note](docs/product-purpose.md) is the business record: who it is for, and no revenue in the MVP.

## Decisions

- [Stack](docs/adr/0001-stack.md). Next.js, ASP.NET Core, PostgreSQL. Matching and scoring are versioned SQL.
- [Data source](docs/adr/0002-data-source.md). A reviewed answer list. Wikidata is not the primary source.
- [Hosting requirements](docs/adr/0003-hosting.md). The list a host has to meet. Superseded by 0005.
- [Hosting choice](docs/adr/0005-hosting-choice.md). Proposed. One small Hetzner server running the Compose stack for staging and production, with a path to a managed database and more servers.
- [Redis](docs/adr/0006-redis-decision.md). Proposed. Not now: shared rate limits come from the proxy, the CDN covers today's puzzle, and the load tests show no other need.
- [Observed rarity](docs/adr/0007-observed-rarity.md). Proposed. Observed data stays off until a prompt has enough plays, ranks answers inside the prompt, and moves a tier by at most one. Simulation in [docs/research/rarity-tier-simulation.md](docs/research/rarity-tier-simulation.md).
- [Football theme](docs/adr/0008-football-theme.md). Proposed. You lead 1 to 0 and defend; there is no scoreline, only points per answer, and the top tier is shown as a goal. The bus wording goes and the tiers get new names.
- [Several guesses](docs/adr/0009-several-guesses.md). Proposed. Three guesses per prompt inside one timer: a wrong guess costs no points, the first correct guess ends the prompt, and "Did you mean" and a repeated guess use no attempt. Amends the one-attempt rule in ADR 0004.
- [Answer judging](docs/adr/0004-answer-judging.md). The server is the only judge. No autocomplete, and no model during play.

## Research

- [Wikidata career coverage](docs/research/wikidata-career-coverage.md). Where a club-career draft is worth reading.
- [Pageview prior rarity](docs/research/pageview-prior.md). Pageviews sort a fame draft. Language editions are the check.
- [Non-club drafts](docs/research/non-club-drafts.md). Ballon d'Or winners, England caps, and the 1966 squads.

## Status

The first schema is [`db/001_schema.sql`](db/001_schema.sql). The diagram is [`docs/db/erd.md`](docs/db/erd.md).

`GET /puzzles/today` returns the prompts scheduled for the current UTC date. The body is the prompt text, its id, and its position. Answers, aliases, fame ratings, and tiers stay in the database. A date with nothing playable is not cached. A playable puzzle is cached until the next 00:00 UTC. The schedule length is whatever that date has. The product starting point is **6 prompts a day** (180 over 30 days).

`GET /health/live` returns 200 while the API process is up. `GET /health/ready` returns 200 when PostgreSQL answers and 503 when it does not. Both return plain text with no details and are not rate-limited.

`POST /puzzles/today/prompts/{promptId}/start` records the server timer for a session. `POST /puzzles/today/prompts/{promptId}/answer` judges free text through SQL. One confident match is scored. Several matches return name and disambiguation only. After the prompt is finished for that session, the curated answer list (names, disambiguation, points) is returned. The response also carries `sampleSize` (correct answers so far for that prompt and date), and the web app shows the same-answer percentages only from 30 correct answers (`MIN_SAMPLE_FOR_SHARE` in `PromptReveal.tsx`); below that it says there are not enough players yet to compare. The API still returns the percentages. **Guesses per prompt** ([ADR 0009](docs/adr/0009-several-guesses.md)): `Game__MaxAttempts` (default 1, at most 5) is how many judged guesses a session gets inside the one timer. A wrong guess with attempts left returns `incorrect` with `attemptsLeft` and **no** answer list; the first correct guess, the last allowed guess, or the deadline ends the prompt and returns the reveal. "Did you mean", blank text and the same guess again (same normalized text) use no attempt. `start` returns `maxAttempts` and `attemptsUsed`, so a refresh keeps the count. Every judged guess is a row in `attempts` (`db/006_attempts.sql`); `submissions` is still the one scored result per session and prompt. The default stays 1 until the game screen handles an unfinished answer (#157). `POST /puzzles/today/prompts/{promptId}/report` stores a wrong or missing report (`answer_reports`). Open reports are listed with [`tools/review/list-open-answer-reports.sql`](tools/review/list-open-answer-reports.sql). Start, answer, and report are rate-limited.

The web app is [`web/`](web/): Next.js App Router, Tailwind, bus-route theme, and `/play` (free-text answers, countdown from the server timer, Did you mean). Browser calls use `/backend/...`. Under Docker Compose the nginx proxy forwards them to the API. Without it (`npm run dev`), Next.js rewrites them to `PARK_THE_BUS_API_URL` (default `http://localhost:5114`).

## Run locally with Docker

With Docker Desktop running, from the repo root:

```powershell
docker compose up --build
```

This starts PostgreSQL, two copies of the API, the web app, and an nginx proxy. Play at `http://localhost:8080`: the proxy serves the pages and sends `/backend/...` to the API, so only that one port is published. A new database gets the schema and a sample seed ([`db/seed/local_seed.sql`](db/seed/local_seed.sql)): six fake prompts, answered by `Alex Common` or `Robin Rare`.

| Command | What it does |
|---|---|
| `docker compose ps` | Show what is running |
| `docker compose logs -f api` | Follow the logs of both API copies |
| `docker compose down` | Stop, keeping the database |
| `docker compose down -v` | Stop and delete the database; the next `up` recreates the seed |

The schema and seed files only run on an empty database, so use `down -v` after changing them.

To see the load balancing, call the API through the proxy a few times. The `X-Upstream` response header is the address of the API copy that answered, and it alternates:

```powershell
1..6 | ForEach-Object { curl.exe -s -i http://localhost:8080/backend/puzzles/today | Select-String "X-Upstream" }
```

To check failover, stop one copy with `docker stop park-the-bus-api-1` (names are in `docker compose ps`). The game keeps working on the other copy; `docker start park-the-bus-api-1` brings it back. The API is no longer published on port 5114; to call it directly, run it by hand as described below.

### Client address behind the proxy

The connection the API sees comes from the proxy, so the player's address travels in `X-Forwarded-For`. Anyone can send that header, so the API believes it only when the connection comes from an address or CIDR range listed in `Proxy__TrustedNetworks` (comma separated). The default is empty, which trusts nothing, and a `/0` range is refused at startup. The rate limit is keyed on the resulting address and the session.

| Hop | What it does |
|---|---|
| Player to nginx | nginx takes the address from the connection. A header the player sent stays earlier in the list and is ignored. |
| nginx to API | Appends that address to `X-Forwarded-For` and sets `X-Forwarded-Proto`. The API reads only the last entry. |
| Compose | The proxy has the fixed address `172.31.250.10`, and only that address is trusted. |
| Staging and production | Set the variable to the server proxy's address. With Cloudflare in front, the proxy must first restore the player's address from `CF-Connecting-IP`, trusting only Cloudflare's published ranges, or every player appears as a Cloudflare address. |

If `docker compose up` reports that the subnet overlaps another Docker network, change `172.31.250.*` in `docker-compose.yml` in all its places.

### Rate limit at the proxy

The API counts requests per process, so two copies would allow twice the limit. The limit that holds across copies is in nginx ([ADR 0006](docs/adr/0006-redis-decision.md)): each client address may call the play endpoints (`start`, `answer`, `report`) at `EDGE_RATE_PER_MINUTE` requests a minute (default 300), with `EDGE_BURST` extra requests allowed at once (default 30). Over the limit, nginx answers `429` before the request reaches any API copy. Pages and `GET /puzzles/today` are not limited. The API's own limit (60 a minute per address and session, per copy) stays as a second guard.

Set the two variables in your shell or an untracked `.env` for Compose. `tools/loadtest/ratelimit.js` with `EVERY_NEW_SESSION=1` measures the proxy limit: about `burst + rate x seconds` requests are accepted whether one or two API copies run (281 in 50 s with the defaults, for both).

nginx counts the address of the connection it receives. In Compose that is the Docker gateway, so every browser on the host shares one count. Behind Cloudflare it would be Cloudflare's address, so the real-IP module must first restore the player's address from `CF-Connecting-IP`, trusting only Cloudflare's ranges (the same step as in the section above).

### Database connection budget

Every API copy keeps its own pool of PostgreSQL connections, and PostgreSQL refuses new ones past `max_connections` (100 by default) with `53300: sorry, too many clients already`. Without a cap, Npgsql allows 100 per copy, so two copies can ask for 200. The 4,000-player load test hit exactly this.

The rule: **API copies x `Maximum Pool Size` + other clients must stay under `max_connections`.** The rarity job and the health check use the same pool, so they are inside the cap. Compose sets `Maximum Pool Size=40` on the connection string:

| | |
|---|---|
| `max_connections` | 100 |
| API copies x pool size | 2 x 40 = 80 |
| Left for `psql`, backups, and admin | 20 |

The setting lives in `ConnectionStrings__ParkTheBus`, so each environment sets its own number and the image does not change. When you add an API copy, or raise `max_connections`, recompute the table: pool size = (`max_connections` - spare) / copies. With a pool cap, extra requests wait for a free connection instead of failing; if the wait passes Npgsql's 15 s default, the request fails with a timeout.

### End-to-end test

One Playwright test plays a full daily set in Chromium: it starts every stop, answers it, reaches the results screen, and checks that the share card has no answer names and that **Copy result** copies it. It runs against the Compose stack above, so it covers the proxy, both API copies, and PostgreSQL.

```powershell
docker compose up --build -d
cd web
npm install
npx playwright install chromium   # once; downloads the browser
npm run test:e2e
```

The base URL is `http://localhost:8080`; set `PLAYWRIGHT_BASE_URL` to change it. The test writes real submissions, so only point it at a local or throwaway database, never staging or production. It reads the number of prompts from the page and relies on the local seed answers (`Alex Common`, `Robin Rare`). `npm test` does not run it.

### Load test around the UTC date change

[`tools/loadtest/rollover.js`](tools/loadtest/rollover.js) is a [k6](https://k6.io) scenario. Each virtual player is a fresh session that plays one full daily set (GET today, then start and answer every prompt), and players arrive at a constant rate. k6 runs in Docker, so nothing is installed. The test uses the local seed and writes real submissions, so run it only against the Compose stack, never staging or production.

```powershell
docker compose up --build -d
./tools/loadtest/run-rollover.ps1 -Now                           # rehearsal: 200 players over 60 s, starts at once
./tools/loadtest/run-rollover.ps1 -Players 1500 -WindowSeconds 30  # heavier
./tools/loadtest/run-rollover.ps1                                # waits, then centres the window on 00:00 UTC
```

The load generator sends every player from one address, so raise the proxy limit first or nginx will answer `429`: `$env:EDGE_RATE_PER_MINUTE = 100000; $env:EDGE_BURST = 10000; docker compose up -d proxy`. Unset both and run it again afterwards to restore the defaults.

It fails the run if more than 1% of requests fail, the p95 latency is over `-P95Ms` (default 1000), or any request is rate limited. It also counts answers that get a 409 because the date changed after the prompt started (`answer_conflicts`; it should be 0, see below), and prints the peak PostgreSQL connections and container CPU. The load generator shares the machine with the stack, so the numbers show how the system behaves, not what a server can carry.

A prompt started just before 00:00 UTC can still be answered just after it. The API judges an answer or report against the puzzle date of the session's own start record (today's or yesterday's date, never older), so the answer scores for the day the prompt was served and the usual timer still applies. A new prompt started after midnight belongs to the new day's puzzle, and the rest of the old set is no longer playable.

## Run the pieces by hand

The API reads `ConnectionStrings__ParkTheBus`. Publish port 5432 on the local database, apply the schema, then:

```powershell
$env:ConnectionStrings__ParkTheBus = "Host=localhost;Database=park_the_bus;Username=postgres;Password=postgres"
dotnet run --project api/ParkTheBus.Api
```

That password is only the local database. `dotnet test api/ParkTheBus.slnx` starts its own PostgreSQL 16 container and runs the matching, scoring, play, report, and rarity-recompute tests. The SQL smoke file `db/001_schema_test.sql` remains a separate psql check.

Apply `db/004_tier_assignment.sql`, `db/005_rarity_recompute.sql` and `db/006_attempts.sql` after the schema (an existing Compose volume only runs its init files when it is empty, so apply `006` by hand: `docker compose exec -T db sh -c 'psql -U postgres -d park_the_bus' < db/006_attempts.sql`; the file is safe to run again). The API hosts a UTC nightly recompute (default 03:00, `Game:RarityRecomputeHourUtc`). A host cron can instead run `SELECT recompute_prompt_answer_rarity();`. The puzzle does not wait on that job. With several API copies, the job takes a PostgreSQL advisory lock first, so one copy runs it and the others skip and log it. To run it from a host cron only, set `Game__EnableRarityRecomputeHostedService=false`.

**Tiers come from the curated fame rating until you switch observed rarity on.** The job always records `observed_count` and `blended_rarity`, so the data builds up, but with `Game__UseObservedRarity=false` (the default) `tier_number` is set from `prior_rarity` only, and a fame edit reaches the tiers at the next run. With `Game__UseObservedRarity=true` the tier follows the blend. Either way the job never changes the tier of a prompt in the puzzle for the current UTC date (the job runs at 03:00, inside that day), so a prompt's points stay the same from 00:00 to 24:00 UTC. A host cron call is `SELECT recompute_prompt_answer_rarity(20, false);`. Re-apply `db/005_rarity_recompute.sql` after pulling this change: it drops the old one-argument function and creates the new one. `assign_prompt_answer_tiers()` (the import step) still re-tiers whatever you run it on, so don't run it for today's prompts.

### API in Docker

Build the image from the repo root:

```powershell
docker build -t ptb-api ./api
```

Run it against the local database. Inside the container `localhost` is the container itself, so the host is `host.docker.internal`. The API listens on 8080 in the container; this publishes it on 5114, where the web app expects it.

```powershell
docker run --rm -p 5114:8080 -e "ConnectionStrings__ParkTheBus=Host=host.docker.internal;Database=park_the_bus;Username=postgres;Password=postgres" ptb-api
```

`http://localhost:5114/puzzles/today` returns today's prompts, or 404 when nothing is scheduled for the UTC date.

### Web app in Docker

The `/backend` rewrite is fixed when the app is built, so the API address is a build argument, not a runtime variable. To reach an API published on port 5114 of local machine:

```powershell
docker build --build-arg PARK_THE_BUS_API_URL=http://host.docker.internal:5114 -t ptb-web ./web
docker run --rm -p 3000:3000 ptb-web
```

Open `http://localhost:3000`. Changing the API address means rebuilding the image. The Compose stack does not need this: its proxy sends `/backend/` to the API, so the web image carries no API address there.

### Published images

After tests pass on `main`, the `publish-images` job in [`ci.yml`](.github/workflows/ci.yml) pushes both images to GitHub Container Registry:

- `ghcr.io/saugat140/park-the-bus-api`
- `ghcr.io/saugat140/park-the-bus-web`

Each image is tagged with the full commit SHA, which is what staging and production deploy, and with a moving `main` tag for the latest build. Pull one with `docker pull ghcr.io/saugat140/park-the-bus-api:<sha>`. New GHCR packages are private; change visibility or repository access under the package's settings.

The published web image is built with the default `PARK_THE_BUS_API_URL`. That is fine behind a proxy that routes `/backend/` to the API, as the Compose stack does; the Next.js rewrite is not used in that setup.

The share card ends with a link to the site, taken from `NEXT_PUBLIC_SITE_URL` (a build argument, like the API address: `docker build --build-arg NEXT_PUBLIC_SITE_URL=https://example.com ./web`). Without it the card uses the placeholder `https://parkthebus.example` until the name and domain are decided (#60). Because Next.js fixes `NEXT_PUBLIC_` values at build time, the published image carries the placeholder, so a production image with the real domain needs its own build.

### Web app without Docker

```powershell
cd web
npm install
npm run dev
```
