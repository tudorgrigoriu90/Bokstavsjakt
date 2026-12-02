// Tests for scripts/check-cost.mjs (BJ-313: no ad SDKs, no paid or LLM API clients).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPackage, deniedReason } from '../check-cost.mjs';

test('deniedReason flags ad SDKs, LLM clients and paid APIs by name or scope', () => {
  assert.match(deniedReason('react-native-google-mobile-ads') ?? '', /ad SDK/);
  assert.match(deniedReason('openai') ?? '', /LLM/);
  assert.match(deniedReason('@anthropic-ai/sdk') ?? '', /LLM/);
  assert.match(deniedReason('@aws-sdk/client-s3') ?? '', /paid/);
  assert.match(deniedReason('react-native-ironsource-mediation') ?? '', /ad SDK/);
});

test('deniedReason allows the services in docs/COSTS.md and look-alike names', () => {
  for (const ok of [
    '@supabase/supabase-js',
    'react-native-purchases',
    'expo-notifications',
    '@sentry/react-native',
    'zod',
    'aint-ai',
    'openai-free-lookalike',
  ]) {
    assert.equal(deniedReason(ok), null, ok);
  }
});

test('checkPackage scans every dependency field', () => {
  const pkg = {
    dependencies: { zod: '^3' },
    devDependencies: { openai: '^4' },
    optionalDependencies: { 'expo-ads-admob': '1' },
  };
  const problems = checkPackage('app/package.json', pkg);
  assert.equal(problems.length, 2);
  assert.match(problems[0] ?? '', /app\/package\.json: devDependencies has "openai"/);
  assert.match(problems[1] ?? '', /expo-ads-admob/);
  assert.deepEqual(checkPackage('x/package.json', {}), []);
});
