# Working on Bokstavsjakt (rules for Claude Code and its agents)

Read `docs/PRD.md` (intent) and `docs/BACKLOG.md` (what to build, in order) before coding.

## Process (binding, PRD §14)

- **TDD:** write the failing test first, then the code, then refactor.
- **Trunk-based on `main`:** one backlog story per commit and per push. Subject starts with the
  story key: `BJ-150: create_room RPC with Pro-enforced limits`. Body says _why_ and records the
  reason for any new dependency (licence, size, maintenance).
- **Quality gate:** `npm run verify` must pass before every push (format, lint 0 warnings,
  typecheck, secret scan, i18n check, knip, tests with coverage thresholds).
- **Same push updates `docs/BACKLOG.md`:** the story's `Status:` goes `TODO → DONE` (or
  `BLOCKED (reason)`). New work gets the next free key (never renumber).
- Ambiguity → record it in `docs/OPEN-QUESTIONS.md`, take the safest reversible option, mention it
  in the commit body.
- Never commit secrets. Only public keys (Supabase publishable key) may appear in client config.

## Feature freeze (owner decision 2026-12-10)

Until the P0 stories of epic **BJ-E23 · Audit remediation** are DONE and a real game has been
played on two phones, only BJ-E23 stories are built. New feature requests go to the backlog as
TODO. Free-text chat and school packs stay hidden until the owner turns them on (OQ-86).

## Pushing when several agents work in parallel

Every agent works on its **own** local branch (`git checkout -B <track>-work origin/main`, e.g.
`core-work`). Worktrees must never share a branch: a commit in one would move HEAD in the
others. Before every push, `git log origin/main..HEAD` must list only your own commits.

```bash
npm run format && npm run verify
git add -A && git commit -m "BJ-xxx: …"
git pull --rebase origin main      # others push too
npm run verify                     # re-run if the rebase brought in changes touching your area
git push origin HEAD:main
```

- `package-lock.json` conflict: `git checkout --theirs package-lock.json && npm install`, then
  `git add package-lock.json && git rebase --continue`.
- `docs/BACKLOG.md` conflict: keep both sides' status changes.
- Avoid adding dependencies outside your track; if you must, say why in the commit body.

## Layout and ownership (tracks)

| Track   | Path                                      | Notes                                                |
| ------- | ----------------------------------------- | ---------------------------------------------------- |
| CORE    | `packages/game-core`, `packages/protocol` | Pure TS, 100 % coverage, JSON test vectors           |
| DB      | `supabase/`                               | SQL migrations, RPCs, RLS, Edge Functions, SQL tests |
| APP     | `app/`                                    | Expo SDK 58 + Expo Router, ≥ 95 % coverage           |
| CONTENT | `packages/content`, `pipeline/`           | Categories, dictionaries, profanity, avatars         |
| DOCS    | `docs/`, `web/`                           | ADRs, privacy, runbooks, GitHub Pages                |

## Local services

- Postgres 16 for SQL tests: `service postgresql start` (user `postgres`, password `postgres`,
  host `localhost`). Tests read `PGHOST`/`PGUSER`/`PGPASSWORD` and create a throw-away database
  per test file, so parallel runs do not collide.
- There is no Docker/Supabase CLI in the build container: `supabase/tests` shims the `auth`,
  `realtime` and `cron` schemas (ADR 0006).

## Conventions

- TypeScript `strict` + `noUncheckedIndexedAccess`. No `any`.
- All user-visible app text comes from `app/src/i18n/{sv,en}.ts` (checked by `npm run check:i18n`).
- Swedish letters Å, Ä, Ö are distinct letters and are never folded (PRD §6.5).
- Invariants: no ads, no upsell during play/validation/podium, server is authoritative for scoring,
  limits and entitlements, consent first, original IP only, cost ≈ $0.
