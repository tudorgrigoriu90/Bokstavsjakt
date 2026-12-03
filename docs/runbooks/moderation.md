# Runbook: moderation — review reports, mute, ban

- **Requirements:** FR-091–FR-095, LEG-3 (store UGC rules) · **Story:** BJ-234 (server part: SQL
  views and admin functions, DB track) · **Owner:** Director · **Cadence:** at least every 2 days,
  and within 24 h of any e-mail to support about abuse.

Google Play's UGC policy requires that reports are acted on and abusive users can be removed.
There is no admin app in MVP: everything happens in the **Supabase dashboard → SQL editor**,
which runs as the `postgres` / service role. The admin views and functions are **not** callable
from the app (`anon` / `authenticated` are denied, tested in SQL).

> **Status (2026-12-03):** written ahead of the server part. The views and functions below are
> the names and arguments fixed by BJ-234's acceptance criteria. Reports (BJ-231) and auto-mute
> (BJ-233) are not on `main` yet. When they land, check the names against the migration and
> update this file in the same commit if anything differs.

> Never copy report snapshots, nicknames or user ids out of the dashboard (chat, e-mail,
> screenshots). They are personal data with a 90-day retention ([PRIVACY.md](../PRIVACY.md), P9).

## What the system does on its own

- Profanity filter on nicknames, custom categories, chat and answers (FR-090).
- Players can report (reason + snapshot), mute and block (FR-091, FR-092); 20 reports per day per
  reporter (NFR-SEC-5).
- **Auto-mute (FR-093):** ≥ 3 reports from distinct reporters in 24 h → the user's chat is muted
  globally for 24 h (`chat_muted_until`), pending review. The player sees "Din chatt är pausad i
  24 timmar medan vi granskar rapporter."
- Reports older than 90 days are deleted by the retention job.

## 1. Review open reports

```sql
-- Oldest first. One row per report with target, reporter, reason, snapshot, room and counts.
select * from public.admin_open_reports order by created_at limit 50;
```

For a target with several reports, look at the history:

```sql
-- All reports about and by the user, previous bans and mutes, account age.
select * from public.admin_user_history where user_id = '<target uuid>';
```

Decide per target using the guide below. Be consistent and proportionate; when in doubt, mute
rather than ban, and dismiss rather than punish on a single unclear report.

| Situation                                                         | Action                                      |
| ----------------------------------------------------------------- | ------------------------------------------- |
| Report is wrong, a joke, or about a valid answer                  | Dismiss                                     |
| Mildly rude chat, first time                                      | Resolve; keep the auto-mute (24 h) if any   |
| Offensive nickname (slur, sexual, a real person's name to harass) | Ban 7 days; add the term to the filter list |
| Repeated harassment, hate speech, sexual content                  | Ban 30 days                                 |
| Threats, sharing someone's personal data, grooming signals        | Ban permanently (`'infinity'`); see §4      |
| Spam / automated play                                             | Ban 30 days                                 |

## 2. Resolve or dismiss a report

```sql
-- status: 'resolved' (action taken) or 'dismissed' (no action). Optionally lift the auto-mute.
select public.admin_resolve_report('<report uuid>', 'dismissed');
select public.admin_resolve_report('<report uuid>', 'resolved');
```

`admin_resolve_report` can also lift an auto-mute (BJ-234 AC 3). Use that when every open
report about an **auto-muted** user is dismissed. The exact argument is documented in the
function's comment in the migration. Afterwards, check with `admin_user_history` that
`chat_muted_until` is cleared.

## 3. Ban a user

```sql
-- Sets profiles.banned_until and logs the action with the reason.
select public.admin_ban_user('<user uuid>', now() + interval '7 days', 'offensive nickname');
select public.admin_ban_user('<user uuid>', 'infinity', 'threats');   -- permanent
```

Effects: `create_room` and `join_room` fail with `banned`; the app shows "Ditt konto är
avstängt" with the end date and the support address. Daily challenge and solo practice keep
working (they have no UGC visible to others besides the leaderboard nickname — rename it if the
nickname is the problem, §5). Then resolve the report(s) (§2).

**Unban** (appeal accepted):

```sql
select public.admin_ban_user('<user uuid>', now(), 'appeal accepted');
```

## 4. Serious cases

- Threats to life, child sexual abuse material or grooming signals: **do not** only ban. Keep the
  snapshot (do not resolve, so retention does not run early), ban permanently and report to the
  police (Polisen, polisen.se). Contact the Director's legal adviser.
- Personal data of a third party posted in chat: ban, and answer the affected person's e-mail;
  chat is not stored beyond the snapshot.

## 5. Fix content

- **Nickname:** set a neutral one so it disappears from leaderboards:
  `update public.profiles set nickname = 'Spelare' where id = '<user uuid>';`
- **Filter gaps:** add the term to the profanity list in `packages/content` (CONTENT track, with
  a test vector) so it is caught for everyone; mention false positives (OQ-8).

## 6. Answer appeals and support e-mail

Reply within 7 days from `support@bokstavsjakt.se`, in Swedish (English if written in English).
Say what was decided, never who reported. Template:

```text
Hej! Tack för att du hörde av dig. Vi har granskat kontot och [häver avstängningen / avstängningen
gäller till {datum}] eftersom [kort skäl enligt villkoren]. Vänliga hälsningar, Bokstavsjakt
```

## 7. Log

Keep a short monthly note (count of reports, dismissed, mutes, bans) — no personal data — in the
release notes, to show moderation is healthy before public rooms (PRD §15, phase 2: 60 days of
healthy moderation metrics).
