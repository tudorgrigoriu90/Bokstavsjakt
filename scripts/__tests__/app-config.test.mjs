// Tests for app/app.config.js (BJ-445 web base path, BJ-458 Firebase config for Android push).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const appConfig = require('../../app/app.config.js');

const BASE = { name: 'Kubi', android: { package: 'se.nyttaai.kubi' }, experiments: {} };

function withEnv(env, fn) {
  const saved = {};
  for (const k of Object.keys(env)) {
    saved[k] = process.env[k];
    if (env[k] === undefined) Reflect.deleteProperty(process.env, k);
    else process.env[k] = env[k];
  }
  try {
    return fn();
  } finally {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) Reflect.deleteProperty(process.env, k);
      else process.env[k] = saved[k];
    }
  }
}

test('without env the config is unchanged', () => {
  const out = withEnv({ EXPO_WEB_BASE_URL: undefined, GOOGLE_SERVICES_FILE: undefined }, () =>
    appConfig({ config: BASE }),
  );
  assert.deepEqual(out, BASE);
});

test('EXPO_WEB_BASE_URL sets the web base path', () => {
  const out = withEnv({ EXPO_WEB_BASE_URL: '/play', GOOGLE_SERVICES_FILE: undefined }, () =>
    appConfig({ config: BASE }),
  );
  assert.equal(out.experiments.baseUrl, '/play');
});

test('GOOGLE_SERVICES_FILE points the Android build at the Firebase config (BJ-458)', () => {
  const out = withEnv({ EXPO_WEB_BASE_URL: undefined, GOOGLE_SERVICES_FILE: '/tmp/gs.json' }, () =>
    appConfig({ config: BASE }),
  );
  assert.equal(out.android.googleServicesFile, '/tmp/gs.json');
  assert.equal(out.android.package, 'se.nyttaai.kubi');
});
