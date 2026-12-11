# Costs (target: $0 / month)

NFR-COST-1..3, PRD §16, BJ-313. Every service the product uses is listed here with its free-tier
limits, our expected cost and the trigger for an upgrade. **Free-tier limits change: the values
below are "at the time of writing" and must be verified on the providers' pricing pages at build
time and before each release** (OQ-9, OQ-28); record the check date in the last column.

## The cost invariant

1. Infrastructure cost is **$0/month** at MVP scale. Store fees on revenue are the only variable cost.
2. **Any change that could create a bill** — a new service, a paid tier, a plan change, a usage
   spike, a new API with metered pricing — is **flagged to the Director before it is merged**
   (NFR-COST-2). Put "COST:" in the commit body and add a row here in the same push.
3. **No runtime AI/LLM calls and no paid APIs** (NFR-COST-3). **No ad SDKs, ever** (PRD §8.1).
   `scripts/check-cost.mjs` (step "Cost invariant" in `npm run verify`) fails if any workspace
   `package.json` lists an ad SDK, an advertising-id/tracking SDK, an LLM client or a paid API
   client from its deny-list.
4. Usage is watched by the `usage_daily` dashboard and a 70 % alert (NFR-SCALE-3, BJ-311); the
   capacity maths is in [docs/CAPACITY.md](CAPACITY.md) (BJ-312).

**Definition of Done reminder (PRD §14.7):** a story is not done if it adds a service, dependency
or setting that can bill us without the Director's written OK and a row in this file.

## Services

| Service                       | Used for                                                                                                             | Free tier (verify at build time)                                                                                                                                                                          | Expected cost              | Upgrade trigger                                                                                  | Verified on |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------ | ----------- |
| Supabase (Free plan)          | Postgres, anonymous Auth, Realtime, Edge Functions, `pg_cron` (ADR-0001)                                             | ≈ 500 MB database, ≈ 5 GB egress, ≈ 50 000 MAU, ≈ 200 concurrent realtime connections, ≈ 2 M realtime messages/month, ≈ 500 k Edge Function calls; 2 free projects; pauses after ~7 days without activity | $0                         | > 70 % of any limit for 7 days → Pro ($25/month) only when revenue covers it (Director decision) | –           |
| Google Play                   | Distribution, billing                                                                                                | Developer account already owned by the Director                                                                                                                                                           | $0 fixed; 15 % of revenue  | Enrol in the 15 % small-developer tier (Director)                                                | –           |
| RevenueCat                    | Purchases, restore, entitlement webhook (ADR-0003)                                                                   | Free below a monthly tracked-revenue threshold (≈ $2.5 k MTR at the time of writing)                                                                                                                      | $0                         | Threshold reached → paid share of revenue (revenue covers it by then)                            | –           |
| PostHog (EU cloud)            | Consented product analytics via the capture API (ADR-0008)                                                           | ≈ 1 M events/month                                                                                                                                                                                        | $0                         | > 70 % of the quota → sample events client-side; never add a card without the Director           | –           |
| Sentry (Developer plan)       | Consented crash reporting, PII scrubbed (NFR-OBS-2)                                                                  | ≈ 5 k errors/month, 1 user                                                                                                                                                                                | $0                         | Quota approached → lower the sample rate                                                         | –           |
| Expo / EAS                    | SDK and tooling; optional EAS Build                                                                                  | SDK free; EAS Free plan has a small monthly build allowance                                                                                                                                               | $0                         | Prefer Gradle builds in CI; never enable paid EAS without the Director                           | –           |
| Expo push service             | Opt-in room invites from a friend (BJ-241), sent by the `push-sender` Edge Function; reminders stay local (ADR-0005) | Free, no quota for normal volumes                                                                                                                                                                         | $0                         | Abuse or very high volume → Director decision                                                    | 2026-12-11  |
| GitHub (repo + Actions)       | Code, CI (`verify`, audit, nightly/manual Android build)                                                             | Private repos: ≈ 2 000 Actions minutes/month on the Free plan; public repos: unlimited                                                                                                                    | $0                         | Minutes > 70 % → slim jobs (OQ-1) or make the repo public (D5)                                   | –           |
| GitHub Pages                  | Privacy policy, terms, join fallback, `assetlinks.json` (BJ-120)                                                     | Free for public repos; private repos need a paid plan (OQ: Pages enablement)                                                                                                                              | $0                         | If the repo stays private and Pages is unavailable: another free static host                     | –           |
| SonarCloud                    | Automatic static analysis of the public repo (BJ-353, `.sonarcloud.properties`)                                      | Free for public projects                                                                                                                                                                                  | $0                         | Repo made private → turn the analysis off rather than pay                                        | 2026-12-11  |
| Mail domain `nytta-ai.se`     | Contact address `info@nytta-ai.se` (OQ-33) in the app, web pages and store listing                                   | Owned and paid by the owner's business, outside this project's budget                                                                                                                                     | $0 to the project          | –                                                                                                | 2026-12-11  |
| Fonts (Rubik, Nunito Sans)    | Bundled UI fonts                                                                                                     | SIL OFL                                                                                                                                                                                                   | $0                         | –                                                                                                | –           |
| Sounds, avatars, dictionaries | Content                                                                                                              | CC0 / CC BY(-SA) / Unicode licence, see `docs/LICENSES.md`                                                                                                                                                | $0                         | –                                                                                                | –           |
| Domain (optional)             | Nicer deep links than the Pages domain (OQ-7)                                                                        | –                                                                                                                                                                                                         | ~100–150 kr/year, optional | Director decision; App Links must be re-verified                                                 | –           |
| Apple Developer Program       | Only if iOS ships (D2)                                                                                               | –                                                                                                                                                                                                         | ~$99/year                  | Director decision                                                                                | –           |

## Deliberately not used (each would add cost or risk)

| Not used                                          | Instead                                         |
| ------------------------------------------------- | ----------------------------------------------- |
| Ad networks / mediation SDKs                      | One-time Pro and packs (PRD §8)                 |
| Runtime LLM / AI APIs                             | Dictionaries, peer review, rules in `game-core` |
| A paid staging project or branching               | Prod + `app_config` feature flags (ADR-0004)    |
| An always-on game server                          | Postgres RPCs + `pg_cron` (ADR-0001)            |
| Server push for reminders                         | Local notifications (ADR-0005)                  |
| Analytics SDKs with autocapture / advertising ids | PostHog capture API, consent-gated (ADR-0008)   |
| SMS / e-mail sending services                     | No accounts, no e-mail collected                |

## Free-plan pause risk

Supabase pauses free projects after a period of inactivity (NFR-REL-7). Jobs that run inside the
database (`pg_cron`) may not count as activity, so the daily usage check in CI (BJ-311), which
calls the project's API, doubles as the keep-alive. If it pauses anyway, follow
[runbooks/supabase-restore.md](runbooks/supabase-restore.md).
