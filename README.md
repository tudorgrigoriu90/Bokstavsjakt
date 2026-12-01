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

## Development

```bash
npm ci
npm run verify   # the quality gate: format, lint (0 warnings), types, secrets, i18n, knip, tests
```

Rules (PRD §14): TDD, trunk-based on `main`, one backlog story per push, commit subject starts
with the story key (`BJ-123: …`), CI must be green before the next story.

SQL tests need a Postgres 16 server; they read the standard `PG*` environment variables
(`PGHOST`, `PGUSER`, `PGPASSWORD`, …).
