# Bokstavsjakt

_Det svenska Stad, land, flod-spelet_ — a real-time Swedish categories word game for friends,
families and classes. Expo (React Native) + Supabase, built to run at ≈ $0/month.

| Where             | What                                                             |
| ----------------- | ---------------------------------------------------------------- |
| `docs/PRD.md`     | Product requirements (source of intent)                          |
| `docs/BACKLOG.md` | Jira-style backlog (source of truth for what to build, in order) |
| `packages/`       | `game-core` (pure rules), `protocol` (schemas), `content` (data) |
| `supabase/`       | Migrations, SQL functions, RLS, Edge Functions, SQL tests        |
| `app/`            | Expo app (Android first, iOS-ready)                              |
| `pipeline/`       | Reproducible content pipeline (dictionaries, licences)           |
| `web/`            | GitHub Pages: privacy policy, terms, join-link fallback          |

## Documentation

| Document                                                         | What                                                                  |
| ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| [docs/API.md](docs/API.md)                                       | Client ↔ server contract (RPCs, realtime events, error codes)         |
| [docs/adr/](docs/adr/0000-template.md)                           | Architecture decisions (ADR 0001–…)                                   |
| [docs/design/README.md](docs/design/README.md)                   | Wireframes, components, tokens, copy guide (build spec for `app/`)    |
| [docs/COSTS.md](docs/COSTS.md)                                   | Every service, free-tier limits, the $0 cost invariant                |
| [docs/CAPACITY.md](docs/CAPACITY.md)                             | Realtime message budget, games / month and rooms on the free plan     |
| [docs/PRIVACY.md](docs/PRIVACY.md)                               | Records of processing (GDPR art. 30) and the privacy review checklist |
| [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md)               | NFR-SEC-1…9 mapped to tests, security review findings                 |
| [docs/RELEASE.md](docs/RELEASE.md)                               | Release process, versioning, pre-release checks, rollout              |
| [docs/QA-CHECKLIST.md](docs/QA-CHECKLIST.md)                     | Director device test checklist (pass/fail per release)                |
| [docs/OPEN-QUESTIONS.md](docs/OPEN-QUESTIONS.md)                 | Ambiguities and the defaults taken                                    |
| [docs/runbooks/](docs/runbooks/supabase-restore.md)              | Operational runbooks (Supabase pause/restore, …)                      |
| [docs/runbooks/moderation.md](docs/runbooks/moderation.md)       | Review reports, mute and ban users in the Supabase SQL editor         |
| [docs/runbooks/add-a-country.md](docs/runbooks/add-a-country.md) | Add a game country: registry, dictionaries, server, app (BJ-425)      |

## Development

```bash
npm ci
npm run hooks:install   # once per clone: the pre-commit hook refuses staged secrets (BJ-346)
npm run verify          # the quality gate: format, lint (0 warnings), types, secrets, i18n, knip, tests
```

`npm run check:secrets:history` scans every commit; CI also runs it weekly
(`.github/workflows/secret-history.yml`).

Rules (PRD §14): TDD, trunk-based on `main`, one backlog story per push, commit subject starts
with the story key (`BJ-123: …`), CI must be green before the next story.

SQL tests need a Postgres 16 server; they read the standard `PG*` environment variables
(`PGHOST`, `PGUSER`, `PGPASSWORD`, …).
