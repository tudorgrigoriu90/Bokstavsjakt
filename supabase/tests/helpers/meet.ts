import type { TestDb } from './testdb';

/**
 * Seats `others` in a fresh room hosted by `host` (at the test clock), so they count as having
 * shared a room (BJ-389: player reports need one). Returns the room id.
 */
export async function meet(db: TestDb, host: string, ...others: string[]): Promise<string> {
  const settings = (await db.sql<{ s: unknown }>(`select bj.default_settings('sv') as s`))[0]?.s;
  const snap = await db.rpc<{ room: { id: string } }>(host, 'create_room', { settings });
  for (const uid of others) {
    await db.sql(
      `insert into room_players (room_id, user_id, nickname, avatar, joined_at, last_seen_at)
       values ($1, $2, 'Spelare', 'av01', bj.now(), bj.now())`,
      [snap.room.id, uid],
    );
  }
  return snap.room.id;
}
