#!/usr/bin/env node
// Android release guard (BJ-280, FR-140, NFR-PERF-5, NFR-COMP-1/2).
//   node scripts/check-android-build.mjs               app.json, target SDK and workflow triggers
//   node scripts/check-android-build.mjs --size FILE   bundletool `get-size total` CSV ≤ 40 MB
// Exits 1 on problems.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Google Play's target API floor for new apps and updates (raise when Play raises it). */
export const PLAY_MIN_TARGET_SDK = 35;
/** NFR-PERF-5: per-device download size. */
export const DOWNLOAD_LIMIT_BYTES = 40 * 1024 * 1024;

const PACKAGE_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/u;
const SEMVER_RE = /^\d+\.\d+\.\d+$/u;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** @param {unknown} json parsed app.json */
export function checkAppJson(json) {
  const expo = /** @type {any} */ (json)?.expo;
  if (!expo) return ['app.json: missing "expo"'];
  const problems = [];
  const android = expo.android ?? {};
  if (!SEMVER_RE.test(String(expo.version))) problems.push('expo.version must be x.y.z');
  if (JSON.stringify(expo.scheme) !== '["kubi","bokstavsjakt"]')
    problems.push('expo.scheme must be ["kubi", "bokstavsjakt"] (old invites keep working, OQ-98)');
  if (expo.orientation !== 'portrait') problems.push('expo.orientation must be "portrait"');
  if (!PACKAGE_RE.test(String(android.package)))
    problems.push('android.package must be a lower-case reverse-domain id (OQ-21)');
  if (!Number.isInteger(android.versionCode) || android.versionCode < 1)
    problems.push('android.versionCode must be a positive integer');
  // BJ-456: before 1.0 every build is 0.MINOR.<versionCode>, so `recommendedVersion` in
  // app_config can tell builds apart and show the update banner on older ones.
  const [major, minor] = String(expo.version).split('.');
  if (major === '0' && Number.isInteger(android.versionCode)) {
    const want = `0.${minor}.${android.versionCode}`;
    if (expo.version !== want)
      problems.push(`expo.version must be ${want} (before 1.0 the patch is the versionCode)`);
  }
  // BJ-457: getExpoPushTokenAsync needs the EAS project id (invite and friend pushes, OQ-84).
  if (!UUID_RE.test(String(expo.extra?.eas?.projectId)))
    problems.push('expo.extra.eas.projectId must be the EAS project UUID');
  const links = (android.intentFilters ?? []).filter((/** @type {any} */ f) =>
    (f.data ?? []).some(
      (/** @type {any} */ d) => d.scheme === 'https' && String(d.pathPrefix).endsWith('/r'),
    ),
  );
  if (links.length === 0) problems.push('android.intentFilters: no https App Link for /r');
  else if (!links.every((/** @type {any} */ f) => f.autoVerify === true))
    problems.push('android.intentFilters: the /r App Link needs autoVerify');
  return problems;
}

/** @param {string} toml react-native/gradle/libs.versions.toml */
export function checkTargetSdk(toml) {
  const m = /^targetSdk\s*=\s*"(\d+)"/mu.exec(toml);
  if (!m) return ['targetSdk not found in libs.versions.toml'];
  const sdk = Number(m[1]);
  return sdk >= PLAY_MIN_TARGET_SDK
    ? []
    : [`targetSdk ${sdk} is below Google Play's floor ${PLAY_MIN_TARGET_SDK}`];
}

/** Top-level `on:` triggers of a workflow (inline list or block mapping; no YAML library). */
export function workflowTriggers(text) {
  const lines = text.split(/\r?\n/u);
  const at = lines.findIndex((l) => /^(on|"on"):/u.test(l));
  if (at < 0) return null;
  const inline = /^(?:on|"on"):\s*\[(.*)\]\s*$/u.exec(lines[at] ?? '');
  if (inline)
    return (inline[1] ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  const triggers = [];
  for (const line of lines.slice(at + 1)) {
    if (/^\S/u.test(line)) break;
    const key = /^ {2}([A-Za-z_]+):/u.exec(line);
    if (key?.[1]) triggers.push(key[1]);
  }
  return triggers;
}

/** OQ-1: the release build costs CI minutes, so it runs on manual dispatch and nightly only. */
export function checkWorkflow(text) {
  const triggers = workflowTriggers(text);
  if (!triggers) return ['android-release.yml: no "on:" triggers'];
  const problems = [];
  for (const t of triggers) {
    if (t !== 'workflow_dispatch' && t !== 'schedule')
      problems.push(`android-release.yml: trigger "${t}" not allowed (OQ-1)`);
  }
  if (!triggers.includes('workflow_dispatch'))
    problems.push('android-release.yml: needs workflow_dispatch');
  if (!triggers.includes('schedule'))
    problems.push('android-release.yml: needs a nightly schedule');
  return problems;
}

/** Largest per-device download from `bundletool get-size total` (CSV header MIN,MAX). */
export function maxDownloadBytes(csv) {
  const [header, row] = csv.trim().split(/\r?\n/u);
  const cols = (header ?? '').split(',');
  const i = cols.indexOf('MAX');
  const value = Number((row ?? '').split(',')[i]);
  if (i < 0 || !Number.isFinite(value)) throw new Error('not bundletool get-size output');
  return value;
}

export function checkDownloadSize(csv) {
  const max = maxDownloadBytes(csv);
  const mb = (n) => (n / 1024 / 1024).toFixed(1);
  return max <= DOWNLOAD_LIMIT_BYTES
    ? []
    : [`download size ${mb(max)} MB exceeds ${mb(DOWNLOAD_LIMIT_BYTES).replace('.0', '')} MB`];
}

function main(argv) {
  const root = new URL('..', import.meta.url);
  const read = (p) => readFileSync(new URL(p, root), 'utf8');
  const sizeAt = argv.indexOf('--size');
  const problems =
    sizeAt >= 0
      ? checkDownloadSize(readFileSync(argv[sizeAt + 1] ?? '', 'utf8'))
      : [
          ...checkAppJson(JSON.parse(read('app/app.json'))),
          ...checkTargetSdk(read('node_modules/react-native/gradle/libs.versions.toml')),
          ...checkWorkflow(read('.github/workflows/android-release.yml')),
        ];
  if (problems.length > 0) {
    for (const p of problems) console.error(`✖ ${p}`);
    process.exit(1);
  }
  console.log(sizeAt >= 0 ? 'android download size: ok' : 'android build config: ok');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
