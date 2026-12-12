# Release process

PRD §14.12, BJ-305. Android first (Google Play); iOS follows the same steps when D2 says so.
Releases are cut from `main` — there are no release branches (trunk-based, PRD §14.2).

## Versioning (semantic)

`MAJOR.MINOR.PATCH` in `app/app.json` (`expo.version`), with a monotonically increasing Android
`versionCode` (build number).

**Before 1.0 (BJ-456):** every build is `0.MINOR.<versionCode>` (0.1.4 is versionCode 4;
`check:android` enforces it). The version name is what the app compares with `app_config`
`versions`, so each build can be told apart: after a build reaches testers, raise
`recommendedVersion` to it (dismissible "new version" banner on older builds) and raise
`minVersion` only when older builds must stop (blocking update screen).

| Bump    | When                                                                                  | Example |
| ------- | ------------------------------------------------------------------------------------- | ------- |
| `MAJOR` | A breaking protocol change (`PROTOCOL_VERSION` bump, `app_config.min_version` raised) | 2.0.0   |
| `MINOR` | New user-visible features (packs, seasonal events, a new mode)                        | 1.1.0   |
| `PATCH` | Bug fixes, copy fixes, content updates without new features                           | 1.0.3   |

- The git tag is `v<version>` on the commit that was built (`git tag v1.0.0 && git push origin v1.0.0`).
- Server migrations must stay compatible with the **previous** released app (expand → release →
  contract), because there is no staging project (ADR-0004). A breaking change raises
  `app_config.min_version` only **after** the new version is at 100 % rollout.

## Tracks and rollout

```text
main (verify green) ──► internal testing ──► closed testing ──► production 20 % ──► production 100 %
                         Director + devices    ≥ 12 testers,       watch 48 h            after 3–7 days
                                               14 days (OQ-16)
```

1. **Internal testing** — every release candidate. The Director and a few devices; QA checklist.
2. **Closed testing** — before the first production release: **≥ 12 testers opted in for 14
   consecutive days** (Google Play rule for new personal developer accounts; OQ-16 / BJ-303).
   Later releases may skip closed testing when the Director decides.
3. **Production, staged rollout 20 %** — watch crash-free sessions (≥ 99.5 %, NFR-REL-5),
   Play vitals, reviews, support mail and the usage dashboard for at least 48 h.
4. **Production 100 %** — after 3–7 days without blockers. **Halt the rollout** in Play Console
   if crash-free sessions drop below 99 %, a data or privacy bug appears, or purchases fail.

## Pre-release checklist (all must be ✓ before the internal-testing upload)

| #   | Check                                                                                                                                                                                                                                                                               | Where / how                                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1   | `npm run verify` green on the release commit; CI green on `main`                                                                                                                                                                                                                    | CI                                                              |
| 2   | Dependency audit gate passes (`npm run audit:gate`)                                                                                                                                                                                                                                 | CI                                                              |
| 3   | Backlog: every story in the release is `DONE`; no open `BLOCKED` story in scope                                                                                                                                                                                                     | `docs/BACKLOG.md`                                               |
| 4   | Migrations applied to prod in file order and the manual smoke test passed (ADR-0004, ADR-0006)                                                                                                                                                                                      | Operator (by hand)                                              |
| 5   | **QA checklist** run on real devices, every row pass with a date                                                                                                                                                                                                                    | [QA-CHECKLIST.md](QA-CHECKLIST.md)                              |
| 6   | **Load test**: 50 simulated clients, a full round ≤ 300 messages per client, p95 ≤ 500 ms                                                                                                                                                                                           | Load simulation (NFR-PERF-1/4), `docs/CAPACITY.md`              |
| 7   | **Accessibility** review: TalkBack pass, 200 % font, contrast test, reduced motion                                                                                                                                                                                                  | NFR-ACC, `docs/design/dark-theme.md`                            |
| 8   | **Security** review: RLS tests, secrets scan, webhook secret check, rate limits                                                                                                                                                                                                     | [SECURITY-REVIEW.md](SECURITY-REVIEW.md) (BJ-316)               |
| 9   | **Privacy** review: `docs/PRIVACY.md` matches the build; policy pages live; consent default off                                                                                                                                                                                     | [PRIVACY.md](PRIVACY.md) (BJ-317), `web/`                       |
| 10  | **Cost** review: `docs/COSTS.md` up to date, usage < 70 % of every limit                                                                                                                                                                                                            | [COSTS.md](COSTS.md), usage dashboard                           |
| 11  | Licences: `docs/LICENSES.md` regenerated and shown in "Om appen / Licenser"                                                                                                                                                                                                         | LEG-5                                                           |
| 12  | Invariants: no ad SDK, no upsell in game screens, server-authoritative scoring, original IP                                                                                                                                                                                         | PRD §14.13                                                      |
| 13  | Store listing, screenshots, data-safety form and content rating up to date (Director)                                                                                                                                                                                               | [store/listing-sv.md](store/listing-sv.md)                      |
| 14  | Swedish changelog written from the template                                                                                                                                                                                                                                         | [store/changelog-template.md](store/changelog-template.md)      |
| 15  | `app_config.min_version` / `recommended_version` planned (raise only after 100 % rollout)                                                                                                                                                                                           | NFR-REL-6                                                       |
| 16  | **Production readiness: own domain.** The app links use the bought domain (`npm run check:links` shows it, not `github.io`) and the live domain test passes: `npm run check:domain` (assetlinks.json with the Play signing fingerprint, join fallback, privacy pages, browser game) | [runbooks/own-domain.md](runbooks/own-domain.md), OQ-91, BJ-411 |

## Building and uploading

1. Bump `expo.version` and the Android `versionCode` in one commit (`BJ-xxx: release 1.0.0`).
2. Build the signed Android App Bundle with the manual release workflow (Gradle in CI, OQ-1).
   The upload key lives only in GitHub secrets (NFR-SEC-6).
3. Check the AAB size (≤ 40 MB per-device download, NFR-PERF-5) in Play Console.
4. Upload to the internal track with the Swedish changelog ("Nyheter"), then promote per the
   rollout plan above.
5. Tag the commit `v<version>`.

## Hotfix

Fix on `main` like any story (TDD, verify), bump `PATCH`, run checklist rows 1–5 and 12, upload
to internal → production with a 20 % staged rollout (closed testing may be skipped). If the bug
is server-side only, ship the migration and skip the app release.

## Rollback

Play Store cannot downgrade users. Instead: **halt the staged rollout**, fix forward with a
higher `versionCode`, and use `app_config` feature flags to switch off a broken feature
immediately (ADR-0004). For a broken migration, ship a forward migration that restores the
previous behaviour.
