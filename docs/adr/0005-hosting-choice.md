# ADR 0005: Hosting choice

Status: proposed, 2026-12-14. Issue #93. Supersedes [ADR 0003](0003-hosting.md).

## Context

ADR 0003 lists what a host has to provide and chooses none. Staging (#35) needs a choice.

The game earns nothing at launch. Revenue is possible only if it grows. So the first requirement is the lowest fixed monthly cost. The second is that growing does not mean rebuilding. The API and the web app already run as containers behind an nginx proxy (#85, #86, #87, #92), the images are published by CI and tagged with the commit SHA (#91), and configuration comes from environment variables only. Any host that runs containers can run them.

## Decision

Run production and staging on one small virtual server at Hetzner Cloud, using Docker Compose. Each environment is its own Compose project on that server, started from the same images.

- **Production:** PostgreSQL, two API copies, the web app, and a proxy. The proxy is the one that is already in the repository, plus TLS.
- **Staging:** the same images and the same shape, with a separate database, separate secrets, and a separate hostname. Staging may be stopped when it is not in use.
- **Images:** pulled from GitHub Container Registry. Deploying means pulling a commit SHA tag and restarting the Compose project. The same SHA goes to staging first, then production.
- **Region:** chosen when the server is created, close to where most players are. This is an open item below.

### How it meets ADR 0003

| Requirement | How it is met |
|---|---|
| Web app and API deployable separately, API as a container | Separate images and separate Compose services. Each can be pulled and restarted alone. |
| API and PostgreSQL in the same region | Same server, so matching never crosses a network. |
| PostgreSQL 16 or newer with `pg_trgm`, `unaccent`, `fuzzystrmatch` | The official `postgres:16` image, already used locally. The schema and seed files already create the extensions. |
| Staging and production with separate databases | Two Compose projects, two databases, two volumes, two sets of credentials. |
| Automated backups and a restore that has been run | See Backups. |
| CDN caching of today's puzzle until the UTC date rolls over | Cloudflare's free plan in front, caching `/backend/puzzles/today` for a short time. Needs cache headers from the API. See Consequences. |
| Monthly spending cap with alerts | A fixed monthly price is the cap. Add a budget alert on the domain and any pay-as-you-go piece, such as storage for backups. |
| Secrets outside the repository | See Secrets. |

This departs from ADR 0003 in one place. ADR 0003 expects the Next.js app on a static or edge host. Here it runs in a container on the same server, and Cloudflare provides the edge caching. If the web app later needs an edge host, it can move on its own, because it is a separate image.

### Domain, DNS, and CDN

- The domain is bought after the name decision (#60) and the checks in #1 and #2. Until then, staging can use the server's address.
- DNS is hosted at Cloudflare. Production and staging are separate hostnames, for example `app.<domain>` and `staging.<domain>`.
- TLS: the server's proxy gets certificates from Let's Encrypt (Caddy, or nginx with certbot). The local nginx configuration has no TLS and stays a local file.

### Secrets

- Environment files on the server, readable only by the deploy user, outside the repository. The repository commits `.env.example` only.
- The deploy key and registry token live in GitHub Actions secrets. The images contain no secrets and no environment-specific values.
- Staging and production use different database passwords and different keys.

### Backups

- Nightly `pg_dump` of each database, copied to storage off the server, with a retention period.
- Hetzner's server backups are an extra layer. They are not the plan, because they cannot restore one database on its own.
- A restore into a scratch database is run before launch (phase 5 in AGENTS.md section 11) and repeated on a schedule. A backup that has never been restored does not count.

### Growing

Each step is a configuration change or a new server, not a rewrite. Take one when a measurement says so, not before.

1. **Resize the server.** The first answer to load.
2. **Move PostgreSQL to a managed database.** Only `ConnectionStrings__ParkTheBus` changes. The connection pool cap (#95) keeps the budget honest.
3. **Add a second server for API copies** behind a load balancer. The rarity job already runs once under an advisory lock (#89) and play state is in PostgreSQL. Rate limits must be shared first (#94).
4. **Change provider.** The same images run on a container platform. Nothing in them is tied to this host.

Redis stays out until a load test calls for it (#96).

## Alternatives

**Azure** (Container Apps, PostgreSQL Flexible Server, Static Web Apps). A strong fit for .NET, managed backups, and a clear path to scale. Rough cost for staging plus production is several times the VPS, mostly from the database and an always-on API copy. Its budgets send alerts but do not stop spending. Chosen later if revenue or operating time makes it worthwhile.

**Split services**: a web host, a container host for the API, and a managed PostgreSQL. Free or cheap at first. Three providers, three bills, and three places to look when something breaks. Free database tiers must be checked for the three extensions. The first thing to outgrow is usually a free tier.

**One platform** (Render or Railway). Simplest to operate. The cost of staging plus production is higher than the VPS, and pricing changed during 2026.

## Consequences

- Fixed, low monthly cost, and a natural spending cap. Prices and plan names changed more than once in 2026, so they are confirmed when the server is ordered.
- The developer owns operations: operating system updates, firewall, SSH keys, backups, and the restore drill. Phase 5 of the infrastructure plan becomes scripts and a runbook in the repository.
- One server is a single point of failure. Two API copies protect against an application crash, not against the server going down. This is accepted for launch and stated here so it is a decision, not a surprise.
- Staging shares hardware with production, so a heavy staging test can slow production. Run load tests (#59) with staging in mind, and stop staging during peak times, or give staging its own small server.
- The 00:00 UTC rush hits one machine. #59 measures it. The first response is a bigger server.
- The API needs cache headers on `/puzzles/today` for the CDN to help. That is a separate issue, not part of this decision.

## Open items

- Region and exact server plan, confirmed against current prices on the day of ordering.
- Where off-server backups are stored, and how long they are kept.
- Cloudflare free plan limits for caching and for the traffic expected at launch.
- Hostnames, after the name decision (#60).
