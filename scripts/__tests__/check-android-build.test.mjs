// Tests for scripts/check-android-build.mjs (BJ-280: Android release config, workflow, size budget).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkAppJson,
  checkTargetSdk,
  checkWorkflow,
  maxDownloadBytes,
  checkDownloadSize,
  DOWNLOAD_LIMIT_BYTES,
  PLAY_MIN_TARGET_SDK,
} from '../check-android-build.mjs';

const GOOD = {
  expo: {
    version: '0.1.1',
    scheme: ['kubi', 'bokstavsjakt'],
    orientation: 'portrait',
    android: {
      package: 'se.nyttaai.kubi',
      versionCode: 1,
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'https', host: 'example.github.io', pathPrefix: '/Bokstavsjakt/r' }],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    extra: { eas: { projectId: '18800410-f97a-4001-999b-d0fa5b2d0283' } },
  },
};

const clone = () => JSON.parse(JSON.stringify(GOOD));

test('the real app.json passes', () => {
  const real = JSON.parse(readFileSync(new URL('../../app/app.json', import.meta.url), 'utf8'));
  assert.deepEqual(checkAppJson(real), []);
});

test('checkAppJson accepts a complete config', () => {
  assert.deepEqual(checkAppJson(GOOD), []);
});

test('checkAppJson needs the EAS project id for push tokens (BJ-457)', () => {
  for (const id of [undefined, '', 'kubi', '18800410-f97a-4001-999b']) {
    const bad = clone();
    bad.expo.extra.eas.projectId = id;
    assert.ok(
      checkAppJson(bad).some((p) => /projectId/.test(p)),
      String(id),
    );
  }
});

test('checkAppJson needs kubi first and keeps the old scheme for old invites (OQ-98)', () => {
  for (const scheme of ['kubi', 'bokstavsjakt', ['bokstavsjakt', 'kubi']]) {
    const bad = clone();
    bad.expo.scheme = scheme;
    assert.ok(
      checkAppJson(bad).some((p) => /scheme/.test(p)),
      JSON.stringify(scheme),
    );
  }
});

test('checkAppJson reports each missing or wrong field', () => {
  const bad = clone();
  bad.expo.version = '1.0';
  bad.expo.scheme = 'other';
  bad.expo.orientation = 'default';
  bad.expo.android.package = 'Se.Bad-Id';
  bad.expo.android.versionCode = 0;
  bad.expo.android.intentFilters[0].autoVerify = false;
  const problems = checkAppJson(bad);
  for (const re of [/version/, /scheme/, /orientation/, /package/, /versionCode/, /autoVerify/]) {
    assert.ok(
      problems.some((p) => re.test(p)),
      `${re} in ${problems.join('; ')}`,
    );
  }
  assert.match(checkAppJson({}).join(';'), /expo/);
  const noFilter = clone();
  noFilter.expo.android.intentFilters = [];
  assert.match(checkAppJson(noFilter).join(';'), /\/r/);
});

test('checkTargetSdk reads the React Native default and enforces the Play floor', () => {
  assert.deepEqual(checkTargetSdk('[versions]\nminSdk = "24"\ntargetSdk = "36"\n'), []);
  assert.match(checkTargetSdk('targetSdk = "33"\n').join(), /33.*35/);
  assert.match(checkTargetSdk('nothing here').join(), /not found/);
  assert.equal(PLAY_MIN_TARGET_SDK, 35);
});

test('the installed React Native targets a current API level', () => {
  const toml = readFileSync(
    // Built from parts: a plain path literal reads as an import of react-native to knip.
    new URL(
      ['../../node_modules', 'react-native', 'gradle/libs.versions.toml'].join('/'),
      import.meta.url,
    ),
    'utf8',
  );
  assert.deepEqual(checkTargetSdk(toml), []);
});

test('checkWorkflow allows only manual dispatch and the nightly schedule (OQ-1)', () => {
  const real = readFileSync(
    new URL('../../.github/workflows/android-release.yml', import.meta.url),
    'utf8',
  );
  assert.deepEqual(checkWorkflow(real), []);
  assert.match(checkWorkflow('on:\n  push:\n    branches: [main]\njobs: {}\n').join(), /push/);
  assert.match(checkWorkflow('on:\n  workflow_dispatch: {}\njobs: {}\n').join(), /schedule/);
  assert.match(checkWorkflow('on: [push]\njobs: {}\n').join(), /workflow_dispatch/);
  assert.match(checkWorkflow('jobs: {}\n').join(), /no "on:"/);
});

test('download size: bundletool get-size CSV, limit 40 MB per device', () => {
  assert.equal(DOWNLOAD_LIMIT_BYTES, 40 * 1024 * 1024);
  assert.equal(maxDownloadBytes('MIN,MAX\n12000000,15000000\n'), 15000000);
  assert.throws(() => maxDownloadBytes('garbage'), /bundletool/);
  assert.deepEqual(checkDownloadSize('MIN,MAX\n1,20000000\n'), []);
  assert.match(checkDownloadSize('MIN,MAX\n1,50000000\n').join(), /47\.7 MB.*40 MB/);
});

test('before 1.0 the patch number is the versionCode, so the update banner can tell builds apart (BJ-456)', () => {
  const same = JSON.parse(JSON.stringify(GOOD));
  same.expo.version = '0.1.7';
  same.expo.android.versionCode = 7;
  assert.deepEqual(checkAppJson(same), []);
  same.expo.version = '0.1.0';
  assert.match(checkAppJson(same).join(';'), /0\.1\.7/);
  same.expo.version = '1.0.0';
  assert.deepEqual(checkAppJson(same), []);
});
