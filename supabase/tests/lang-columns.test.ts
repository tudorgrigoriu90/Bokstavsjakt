/**
 * BJ-425 · OQ-96: every table with per-country data has a `lang` column and an index that starts
 * with it, so one country can be exported, moved or deleted on its own later. Every table of the
 * public schema is classified here; a new table fails this test until someone decides what it is.
 */
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/** Per-country data: `lang` column, foreign key to the registry, an index starting with `lang`. */
const PER_COUNTRY = [
  'category_library',
  'daily_answers',
  'daily_challenges',
  'daily_starts',
  'daily_stats',
  'daily_streak_shields',
  'daily_streaks',
  'dictionary_entries',
  'language_folds',
  'league_history',
  'league_members',
  'league_seasons',
  'private_leagues',
  'profanity_allow',
  'profanity_terms',
  'seasonal_sets',
];

/** Everything else, with the reason it has no `lang` of its own. */
const OTHER: Record<string, string> = {
  // The registry itself.
  languages: 'the registry: one row per country (code)',
  ui_languages: 'the registry of app and profanity-list languages',
  // Reached through a per-country parent.
  private_league_members: 'via private_leagues (league_id)',
  // Rooms live for 24 hours; their country is settings.language and travels with the room.
  rooms: 'ephemeral (24 h); country in settings.language',
  room_players: 'ephemeral, via rooms',
  room_invites: 'ephemeral, via rooms',
  rounds: 'ephemeral, via rooms',
  round_submissions: 'ephemeral, via rooms',
  answers: 'ephemeral, via rooms',
  answer_reports: 'ephemeral, via rooms',
  review_done: 'ephemeral, via rooms',
  review_group_cache: 'ephemeral, via rooms',
  // One account plays in every country (OQ-70): account data is not per country.
  profiles: 'account',
  entitlements: 'account (Pro and packs are bought once, OQ-70)',
  entitlement_events: 'account (store events)',
  entitlement_log: 'account (store events)',
  friendships: 'account',
  blocks: 'account',
  co_players: 'account',
  head_to_head: 'account',
  category_sets: 'account (saved custom sets)',
  player_stats: 'account statistics over all countries',
  stats_games: 'account statistics over all countries',
  player_category_stats: 'account statistics keyed by category id (OQ-201)',
  player_rare_answers: 'account statistics keyed by category id (OQ-201)',
  answer_frequency: 'keyed by category id, shared where countries share an id (OQ-201)',
  push_tokens: 'account; its lang is the app language of the push, not a country',
  push_outbox: 'account, short-lived queue',
  moderation_reports: 'account / moderation',
  idempotency_keys: 'account, short-lived',
  // Operations and configuration.
  app_config: 'global configuration (country flags are keys "country.<code>" inside flags)',
  packs: 'global catalogue of store products; their categories are per country in category_library',
  club_drops: 'via packs (pack_id)',
  rate_limit_events: 'operations',
  request_counts: 'operations',
  usage_active_users: 'operations',
  usage_daily: 'operations',
};

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

describe('per-country data can be told apart by lang (OQ-96)', () => {
  it('classifies every table of the public schema', async () => {
    const tables = await db.sql<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public' order by tablename`,
    );
    expect(tables.map((t) => t.tablename)).toEqual([...PER_COUNTRY, ...Object.keys(OTHER)].sort());
    expect(PER_COUNTRY.filter((t) => t in OTHER)).toEqual([]);
  });

  it('every table that has a lang column is per-country data, except the app language of a push', async () => {
    const rows = await db.sql<{ table_name: string }>(
      `select table_name from information_schema.columns
        where table_schema = 'public' and column_name = 'lang' order by table_name`,
    );
    expect(rows.map((r) => r.table_name)).toEqual([...PER_COUNTRY, 'push_tokens'].sort());
  });

  it.each(PER_COUNTRY)(
    '%s: lang is not null and points at a registered language',
    async (table) => {
      const [column] = await db.sql<{ is_nullable: string }>(
        `select is_nullable from information_schema.columns
        where table_schema = 'public' and table_name = $1 and column_name = 'lang'`,
        [table],
      );
      expect(column).toEqual({ is_nullable: 'NO' });
      // The registry tables a lang may point at, directly or through a parent's (lang, …) key.
      const targets = await db.sql<{ target: string }>(
        `select distinct f.relname as target
         from pg_constraint c
         join pg_class t on t.oid = c.conrelid
         join pg_class f on f.oid = c.confrelid
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
        where c.contype = 'f' and t.relname = $1 and t.relnamespace = 'public'::regnamespace
          and a.attname = 'lang'`,
        [table],
      );
      expect(targets.length).toBeGreaterThan(0);
      for (const { target } of targets) {
        expect(['languages', 'ui_languages', ...PER_COUNTRY]).toContain(target);
      }
    },
  );

  it.each(PER_COUNTRY)('%s: has an index that starts with lang', async (table) => {
    const indexes = await db.sql<{ first: string }>(
      `select a.attname as first
         from pg_index i
         join pg_class t on t.oid = i.indrelid
         join pg_attribute a on a.attrelid = t.oid and a.attnum = i.indkey[0]
        where t.relname = $1 and t.relnamespace = 'public'::regnamespace`,
      [table],
    );
    expect(indexes.map((i) => i.first)).toContain('lang');
  });
});
