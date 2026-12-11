# Runbook: moving the invite links to our own domain

Owner decision 2026-12-10 (OQ-91): a domain is bought **before production**. Until then the links
use the GitHub project site (`https://tudorgrigoriu90.github.io/Bokstavsjakt/r/<CODE>`), where
Android cannot verify App Links, so a link opens the web fallback page with an "Öppna i appen"
button. With our own domain a link opens the app directly. Production readiness requires the
domain **and** a passing domain test (`docs/RELEASE.md`, check 16).

Everything is prepared (BJ-411); the steps below take about 30 minutes plus DNS time.

**Chosen domain (owner, 2026-12-11, BJ-445):** the subdomain `kubi.nytta-ai.se` of the owner's
company domain, so nothing new is bought. DNS: `CNAME kubi → tudorgrigoriu90.github.io` (done).
The site is deployed by GitHub Actions, which ignores `web/CNAME`: the custom domain must also be
typed in the repository's Settings → Pages → Custom domain (owner). For a subdomain, step 2's A
records are replaced by that one CNAME.

## 1. Buy the domain (owner)

Any registrar. Turn on WHOIS privacy so no home address is published.

## 2. Point the domain at GitHub Pages (owner)

At the registrar's DNS settings for the apex domain (`example.se`):

| Type | Name | Value           |
| ---- | ---- | --------------- |
| A    | @    | 185.199.108.153 |
| A    | @    | 185.199.109.153 |
| A    | @    | 185.199.110.153 |
| A    | @    | 185.199.111.153 |

Then GitHub → repository Settings → Pages → Custom domain: `example.se`, and tick **Enforce
HTTPS** once the certificate is issued. Verify the domain for the account (Settings → Pages →
Verified domains) so no one else can claim it.

## 3. Switch the app and the site (one commit)

```bash
node scripts/link-domain.mjs --set example.se   # app/app.json + web/CNAME
npm run format && npm run verify                # includes the link consistency check
```

This sets the Android intent filter to `https://example.se/r` (autoVerify), the iOS associated
domain, `extra.pagesDomain` / `extra.pagesBaseUrl` (privacy, terms and invite URLs) and
`web/CNAME`. The Pages workflow then builds the browser game for `/play`. Older app versions keep
working: their links point at the old address, whose join page still works.

## 4. Fill in the signing fingerprint (owner)

Play Console → the app → Setup → App signing → **App signing key certificate**: copy the SHA-256
fingerprint into `web/.well-known/assetlinks.json` (replace `TODO-DIRECTOR`). Add the upload key's
fingerprint as a second entry if you install builds that Play has not re-signed.

## 5. Domain test (required for production)

```bash
npm run check:domain            # tests the domain in app.json
npm run check:domain -- example.se
```

It must print `ready for production`. It checks that
`https://example.se/.well-known/assetlinks.json` is served as JSON without a redirect, names
`se.nyttaai.kubi` with a real SHA-256 fingerprint, and that `/r/`, `/privacy`, `/integritet`
and `/play/` answer. Then on a phone with the new build: Settings → Apps → Kubi → Open by default
shows the domain as verified, and tapping an invite link in a chat opens the app.
