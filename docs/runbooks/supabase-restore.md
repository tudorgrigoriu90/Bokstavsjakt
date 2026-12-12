# Runbook: Supabase free project paused (or lost) — restore

- **Requirement:** NFR-REL-7 (free-plan pause risk), PRD §17 · **Owner:** Director (console access)
  with Claude Code for verification · **Time:** 5–15 min for a pause; 1–2 h for a rebuild

Supabase pauses free-plan projects after a period of inactivity (about a week at the time of
writing; verify). A paused project rejects every API call, so the app shows the offline / "Något
gick fel" states and nobody can play. Data is kept while paused, but paused free projects can be
**deleted after a longer period** (check Supabase's current policy), so act quickly.

## 1. Prevent

- The **daily usage check** (GitHub Actions, BJ-311) calls the project's REST API with the
  publishable key every day. API traffic counts as activity; database-internal `pg_cron` jobs
  alone may not. Keep that workflow enabled even when nothing else runs.
- Watch for Supabase's "project will be paused" e-mail to the Director's account.
- Keep **migrations in the repo** (`supabase/migrations`) as the source of truth for the schema,
  so a project can always be rebuilt (step 4).

## 2. Detect

Symptoms: every RPC fails, the CI usage check fails, the dashboard shows the project as
**Paused**. Confirm in the Supabase dashboard → Project → status banner.

## 3. Restore a paused project (normal case)

1. Sign in to the Supabase dashboard with the Director account.
2. Open the project → **Restore project** (or "Resume"). Wait until the status is **Active**
   (usually a few minutes).
3. Check that the project URL and keys did not change (Settings → API). They normally do not; if
   they did, update the CI secrets and the app's `EXPO_PUBLIC_SUPABASE_URL` / publishable key and
   ship an app update.
4. Verify:
   - Re-run the CI usage check (Actions → the usage workflow → "Run workflow") — it must pass.
   - Run the manual release smoke test (ADR-0006) — `get_app_config`, `ensure_profile`,
     `create_room` against the real project.
   - In SQL editor: `select * from cron.job;` — the scheduled jobs (room sweep every minute,
     daily challenge creation, retention, usage) are listed and `cron.job_run_details` shows new
     runs within minutes.
   - Check that today's daily challenge exists:
     `select * from public.daily_challenges where date = (now() at time zone 'Europe/Stockholm')::date;`
     If it is missing (the job did not run while paused), run the hourly job once by hand:
     `select bj.daily_job();` (job `bj-daily`, BJ-212). It creates today and tomorrow and freezes
     the results of past days. `get_daily` also creates today's challenge on first use.
   - Open the app on a device: create a room, join from a second device, play one round.
5. Note the incident (date, duration, cause) in the release log / `docs/OPEN-QUESTIONS.md` if
   something must change.

Rooms that were open when the project paused are stale; the `pg_cron` sweep closes rooms whose
deadlines passed (NFR-REL-4), and the 24 h retention job removes them. Players simply create a new
room.

## 4. Rebuild (project deleted or unrecoverable)

Only game content is lost that would have been deleted within 24 h anyway; profiles, stats,
entitlements and moderation records are lost unless a backup exists. Purchases remain valid at
the store and are **restored by RevenueCat** ("Återställ köp" + the webhook rebuilds
`entitlements`).

1. Create a new free project in an **EU region** (the privacy policy says data is stored in the
   EU).
2. Enable anonymous sign-ins (Authentication → Providers) and the `pg_cron` extension.
3. Apply all migrations in `supabase/migrations` in file-name order (SQL editor or management
   API, ADR-0004) to the new project, then every `supabase/seed/<code>/dictionary_entries.sql`.
4. Set Edge Function secrets (RevenueCat webhook secret) and deploy the functions; update the
   RevenueCat webhook URL.
5. Update CI secrets and the app config (URL + publishable key), build and release an app update
   (`docs/RELEASE.md`); the old app version will fail until players update — raise
   `app_config.min_version` in the new project so the "Dags att uppdatera" screen appears for
   anyone who reaches it.
6. Run the verification list in step 3.4.
7. Record what was lost and inform players in the store changelog if stats were reset.

## 5. Backups (free plan)

The free plan has no point-in-time recovery. If the Director wants a safety net at $0, run a
manual `pg_dump` of the schema and the small tables (`profiles`, `entitlements`,
`category_sets`, `moderation_reports`) before each release and keep it **outside the repo** (it
contains personal data; follow `docs/PRIVACY.md` retention).
