// Tests for scripts/check-privacy.mjs (BJ-317: no e-mail, phone, location or ad-id columns).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMigration, declaredColumns } from '../check-privacy.mjs';

const SQL = `
create table public.profiles (
  id uuid primary key references auth.users (id),
  nickname text not null, -- shown to others
  avatar text not null,
  age_confirmed boolean not null default false,
  constraint nickname_len check (char_length(nickname) between 2 and 16)
);
/* a comment mentioning email_address must not count */
alter table public.rooms add column if not exists last_activity_at timestamptz;
`;

test('declaredColumns finds create-table and add-column names, not constraints or comments', () => {
  assert.deepEqual(declaredColumns(SQL), [
    'id',
    'nickname',
    'avatar',
    'age_confirmed',
    'last_activity_at',
  ]);
});

test('checkMigration accepts the allowed data', () => {
  assert.deepEqual(checkMigration('m.sql', SQL), []);
});

test('checkMigration flags every forbidden kind of personal data', () => {
  const bad = `create table public.x (
  email text,
  phone_number text,
  latitude float8,
  ip_address inet,
  advertising_id text,
  device_id text,
  expo_push_token text
);
alter table public.y add column location text;`;
  const problems = checkMigration('m.sql', bad).join('\n');
  for (const what of [
    'e-mail',
    'phone',
    'location',
    'IP address',
    'advertising id',
    'device id',
    'push token',
  ]) {
    assert.match(problems, new RegExp(what));
  }
  assert.equal(checkMigration('m.sql', bad).length, 8);
});

test('checkMigration does not flag look-alike innocent names', () => {
  const ok = `create table public.z (
  emailed_count int,
  reported_at timestamptz,
  display_text text,
  ip_rate_limit int,
  relocated boolean,
  thread_id uuid,
  upload_id uuid
);`;
  assert.deepEqual(checkMigration('m.sql', ok), []);
});
