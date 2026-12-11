# Owner tasks

Things only the Director (the owner) can do: accounts, money, legal and devices. Each row says what
it unblocks. Code work is in `docs/BACKLOG.md` (epic BJ-E23); decisions are in
`docs/OPEN-QUESTIONS.md`. Updated 2026-12-10 after `PROJECT_AUDIT_REPORT.md`.

## Before the first closed test

| #   | Task                                                                                                                                                                                                                                                                                  | Why / unblocks                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | ~~Play a full game on two real phones (Android + Android or web) and note anything odd.~~ **Done (owner, by 2026-12-11).**                                                                                                                                                            | PROD-1 / G2: no device has run a full game yet.                                                |
| 2   | ~~Buy the domain before production, point it at GitHub Pages~~ **DNS done 2026-12-11: `kubi.nytta-ai.se` (BJ-445).** Left: set it as the Pages custom domain with Enforce HTTPS, verify `nytta-ai.se` in GitHub, and fill in the Play signing fingerprint; the domain test must pass. | OQ-91 decided: own domain. Steps in `docs/runbooks/own-domain.md`; `docs/RELEASE.md` check 16. |
| 3   | Add the GitHub Actions secrets (Supabase URL, service key, access token, keystore).                                                                                                                                                                                                   | BJ-124, OPS-5, H2: CI deploys, monitoring jobs and migrations need them.                       |
| 4   | Create Sentry and PostHog projects (EU) and add their public keys, or decide to launch without them.                                                                                                                                                                                  | Crash reports and analytics; both stay off under 13 (OQ-87).                                   |
| 5   | Confirm the Expo push service as a processor, add the EAS `projectId`, then deploy `push-sender` and set `pushSender`.                                                                                                                                                                | OQ-84: friend-invite pushes.                                                                   |
| 6   | Read the Swedish copy once and mark what sounds wrong.                                                                                                                                                                                                                                | BJ-330.                                                                                        |
| 7   | Recruit closed testers (Play needs 12 for 14 days for new personal accounts).                                                                                                                                                                                                         | BJ-303.                                                                                        |

## Before the store release

| #   | Task                                                                                                                             | Why / unblocks      |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 8   | ~~Final name, trademark search and package id.~~ **Done (owner, 2026-12-11): Kubi; package id `se.nyttaai.kubi` (OQ-98).**       | BJ-300, PROD-3.     |
| 9   | Legal contact address for the privacy policy (not the home address in a public repo).                                            | OQ-68.              |
| 10  | Prices for Pro, packs and Club.                                                                                                  | BJ-301.             |
| 11  | Play Console: data-safety form, content rating, target audience and the **Families policy** (under-13 path kept).                | BJ-334, OQ-87.      |
| 12  | Short legal check: GDPR art. 8 (age of digital consent 13 in Sweden, 16 in Romania) for the under-13 path and analytics consent. | OQ-87, OPS-16.      |
| 13  | Load the full dictionaries (OPS-14) or accept the smaller word lists for launch.                                                 | Validation quality. |
| 14  | Decide when free-text chat ships (off until then).                                                                               | OQ-86.              |

## Later

| #   | Task                                                                                                                                 | Why / unblocks                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| 15  | Off-site database backups (weekly `pg_dump` to private storage).                                                                     | OQ-90 / OPS-4: the free tier has no point-in-time recovery. |
| 16  | Rule for packs a Club member keeps after leaving (back catalogue).                                                                   | REV-4.                                                      |
| 17  | Legal view on keeping a hash of banned accounts after deletion.                                                                      | SEC-11.                                                     |
| 18  | Live-project checks only the owner can see: billing alerts, Supabase dashboard auth settings, RevenueCat webhook secret.             | Audit §13.6.                                                |
| 19  | Find a native speaker for each new country (Polish, Czech, Greek, Hungarian) to review the app text, word lists and the letter rule. | BJ-E24, OQ-95.                                              |
