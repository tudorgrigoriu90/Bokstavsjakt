import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  // Free-text chat is off at launch (BJ-371); these tests cover it as if the owner turned it on.
  await db.sql(
    `update app_config set value = jsonb_set(value, '{freeTextChat}', 'true') where key = 'flags'`,
  );
});
afterAll(async () => {
  await db.close();
});
afterEach(() => {
  db.clock.reset();
});

interface Snap {
  room: { id: string; code: string };
}

const T0 = Date.parse('2026-12-01T18:00:00Z');
const at = (ms: number) => db.clock.set(new Date(T0 + ms));

/** A room in LOBBY with a host and one guest, both 13+ confirmed unless said otherwise. */
async function room(chatMode = 'free', guestConfirmed = true) {
  const host = await db.createUser({ ageConfirmed: true });
  const s = await db.rpc<Snap>(host, 'create_room', { settings: { chatMode: 'free' } });
  const guest = await db.createUser({ ageConfirmed: true });
  await db.rpc(guest, 'join_room', { code: s.room.code });
  if (chatMode !== 'free') {
    await db.rpc(host, 'update_room_settings', { roomId: s.room.id, settings: { chatMode } });
  }
  if (!guestConfirmed) {
    await db.sql('update profiles set age_confirmed = false where id = $1', [guest]);
  }
  await db.clearBroadcasts();
  return { host, guest, roomId: s.room.id };
}

const chat = (uid: string, roomId: string, body: Record<string, unknown>) =>
  db.rpc(uid, 'send_chat', { roomId, ...body });
const react = (uid: string, roomId: string, emoji: string) =>
  db.rpc(uid, 'send_reaction', { roomId, emoji });
const chatFail = (uid: string, roomId: string, body: Record<string, unknown>) =>
  failure(db, uid, 'send_chat', { roomId, ...body });
const events = async (roomId: string) =>
  (await db.broadcasts(`room:${roomId}`)).map((b) => ({
    type: b.payload.type,
    payload: b.payload.payload,
  }));

describe('send_chat (BJ-221)', () => {
  it('broadcasts free text and phrases with the sender and server time', async () => {
    const { host, guest, roomId } = await room();
    at(0);
    expect(await chat(guest, roomId, { text: 'Snyggt spelat!' })).toEqual({ ok: true });
    at(5000);
    await chat(host, roomId, { phraseId: 'en-runda-till' });
    expect(await events(roomId)).toEqual([
      {
        type: 'chat',
        payload: {
          userId: guest,
          text: 'Snyggt spelat!',
          phraseId: null,
          sentAt: '2026-12-01T18:00:00.000Z',
        },
      },
      {
        type: 'chat',
        payload: {
          userId: host,
          text: null,
          phraseId: 'en-runda-till',
          sentAt: '2026-12-01T18:00:05.000Z',
        },
      },
    ]);
  });

  it('masks profanity instead of failing', async () => {
    const { guest, roomId } = await room();
    await chat(guest, roomId, { text: 'du är en hora' });
    expect((await events(roomId))[0]?.payload).toMatchObject({ text: 'du är en ****' });
  });

  it('stores nothing: the text appears in no table except the realtime transport', async () => {
    const { guest, roomId } = await room();
    const marker = 'unikt-chattmeddelande-4711';
    await chat(guest, roomId, { text: marker });
    const tables = await db.sql<{ s: string; t: string }>(
      `select table_schema as s, table_name as t from information_schema.tables
        where table_schema in ('public', 'admin', 'bj', 'auth') and table_type = 'BASE TABLE'`,
    );
    expect(tables.length).toBeGreaterThan(10);
    const hits: string[] = [];
    for (const { s, t } of tables) {
      const [row] = await db.sql<{ n: number }>(
        `select count(*)::int as n from "${s}"."${t}" x where x::text like $1`,
        [`%${marker}%`],
      );
      if (row?.n) hits.push(`${s}.${t}`);
    }
    expect(hits).toEqual([]);
    // The transport did carry it.
    expect(JSON.stringify(await events(roomId))).toContain(marker);
  });

  it('mode off → chat_off; free text in phrases mode → phrases_only (phrases still work)', async () => {
    const off = await room('off');
    expect(await chatFail(off.guest, off.roomId, { phraseId: 'hej' })).toMatchObject({
      code: 'chat_off',
    });
    const phrases = await room('phrases');
    expect(await chatFail(phrases.guest, phrases.roomId, { text: 'hej' })).toMatchObject({
      code: 'phrases_only',
    });
    await expect(chat(phrases.guest, phrases.roomId, { phraseId: 'hej' })).resolves.toEqual({
      ok: true,
    });
  });

  it('free text from a profile without age confirmation → phrases_only', async () => {
    const { guest, roomId } = await room('free', false);
    expect(await chatFail(guest, roomId, { text: 'hej' })).toMatchObject({
      code: 'phrases_only',
    });
    await expect(chat(guest, roomId, { phraseId: 'hej' })).resolves.toEqual({ ok: true });
  });

  it('free text with the freeTextChat flag off → phrases_only', async () => {
    const { guest, roomId } = await room();
    // Bypass the flag trigger's room drop to test the send-time check on its own.
    await db.sql(`alter table app_config disable trigger app_config_flags`);
    await db.sql(
      `update app_config set value = jsonb_set(value, '{freeTextChat}', 'false') where key = 'flags'`,
    );
    try {
      expect(await chatFail(guest, roomId, { text: 'hej' })).toMatchObject({
        code: 'phrases_only',
      });
    } finally {
      await db.sql(
        `update app_config set value = jsonb_set(value, '{freeTextChat}', 'true') where key = 'flags'`,
      );
      await db.sql(`alter table app_config enable trigger app_config_flags`);
    }
  });

  it('during ANSWERING → wrong_state; in a closed room → wrong_state', async () => {
    const { guest, roomId } = await room();
    await db.sql(`update rooms set state = 'ANSWERING' where id = $1`, [roomId]);
    expect(await chatFail(guest, roomId, { phraseId: 'hej' })).toMatchObject({
      code: 'wrong_state',
    });
    await db.sql(`update rooms set state = 'CLOSED' where id = $1`, [roomId]);
    expect(await chatFail(guest, roomId, { phraseId: 'hej' })).toMatchObject({
      code: 'wrong_state',
    });
  });

  it('a globally muted user → chat_muted until the mute ends', async () => {
    const { guest, roomId } = await room();
    at(0);
    await db.sql(`update profiles set chat_muted_until = $2 where id = $1`, [
      guest,
      new Date(T0 + 60_000),
    ]);
    expect(await chatFail(guest, roomId, { phraseId: 'hej' })).toMatchObject({
      code: 'chat_muted',
    });
    at(60_000);
    await expect(chat(guest, roomId, { phraseId: 'hej' })).resolves.toEqual({ ok: true });
  });

  it('a non-member → not_member', async () => {
    const { roomId } = await room();
    const outsider = await db.createUser();
    expect(await chatFail(outsider, roomId, { phraseId: 'hej' })).toMatchObject({
      code: 'not_member',
    });
  });

  it('1 message per 2 s per user → rate_limited; rejected sends do not count', async () => {
    const { guest, roomId } = await room();
    at(0);
    await chat(guest, roomId, { phraseId: 'hej' });
    at(1999);
    expect(await chatFail(guest, roomId, { phraseId: 'hej' })).toEqual({
      code: 'rate_limited',
      detail: { action: 'chat' },
    });
    at(2000);
    await expect(chat(guest, roomId, { phraseId: 'hej' })).resolves.toEqual({ ok: true });
  });

  it('chat and reactions together: 1 event per second per room → rate_limited', async () => {
    const { host, guest, roomId } = await room();
    at(0);
    await chat(guest, roomId, { phraseId: 'hej' });
    at(500);
    expect(await chatFail(host, roomId, { phraseId: 'hej' })).toEqual({
      code: 'rate_limited',
      detail: { action: 'room' },
    });
    expect(await failure(db, host, 'send_reaction', { roomId, emoji: '👏' })).toEqual({
      code: 'rate_limited',
      detail: { action: 'room' },
    });
    at(1000);
    await expect(react(host, roomId, '👏')).resolves.toEqual({ ok: true });
    at(1500);
    expect(await chatFail(guest, roomId, { phraseId: 'hej' })).toMatchObject({
      code: 'rate_limited',
    });
    expect((await events(roomId)).map((e) => e.type)).toEqual(['chat', 'reaction']);
  });

  it.each([
    [{}, { reason: 'exactly one of text and phraseId' }],
    [{ text: 'a', phraseId: 'hej' }, { reason: 'exactly one of text and phraseId' }],
    [{ text: 'å'.repeat(121) }, { field: 'text' }],
    [{ text: '   ' }, { field: 'text' }],
    [{ phraseId: 'finns-inte' }, { field: 'phraseId' }],
    [{ text: 5 }, { badType: 'text' }],
    [{ phraseId: 'hej', emoji: '👏' }, { unknownKey: 'emoji' }],
  ])('invalid %j → invalid_payload %j', async (body, detail) => {
    const { guest, roomId } = await room();
    expect(await chatFail(guest, roomId, body)).toEqual({ code: 'invalid_payload', detail });
  });

  it('120 characters is fine', async () => {
    const { guest, roomId } = await room();
    await expect(chat(guest, roomId, { text: 'ö'.repeat(120) })).resolves.toEqual({ ok: true });
  });
});

describe('send_reaction (BJ-221)', () => {
  it('broadcasts an emoji of the content set', async () => {
    const { guest, roomId } = await room('phrases');
    expect(await react(guest, roomId, '🔥')).toEqual({ ok: true });
    expect(await events(roomId)).toEqual([
      { type: 'reaction', payload: { userId: guest, emoji: '🔥' } },
    ]);
  });

  it('unknown emoji → invalid_payload; off → chat_off; answering → wrong_state', async () => {
    const { guest, roomId } = await room();
    expect(await failure(db, guest, 'send_reaction', { roomId, emoji: '💩' })).toEqual({
      code: 'invalid_payload',
      detail: { field: 'emoji' },
    });
    const off = await room('off');
    expect(
      await failure(db, off.guest, 'send_reaction', { roomId: off.roomId, emoji: '👏' }),
    ).toMatchObject({ code: 'chat_off' });
    await db.sql(`update rooms set state = 'ANSWERING' where id = $1`, [roomId]);
    expect(await failure(db, guest, 'send_reaction', { roomId, emoji: '👏' })).toMatchObject({
      code: 'wrong_state',
    });
  });

  it('a muted user may still react; 1 reaction per 2 s per user', async () => {
    const { guest, roomId } = await room();
    at(0);
    await db.sql(`update profiles set chat_muted_until = 'infinity' where id = $1`, [guest]);
    await react(guest, roomId, '👏');
    at(1500);
    expect(await failure(db, guest, 'send_reaction', { roomId, emoji: '👏' })).toEqual({
      code: 'rate_limited',
      detail: { action: 'reaction' },
    });
    at(2000);
    await expect(react(guest, roomId, '🎉')).resolves.toEqual({ ok: true });
  });

  it('a non-member → not_member', async () => {
    const { roomId } = await room();
    const outsider = await db.createUser();
    expect(await failure(db, outsider, 'send_reaction', { roomId, emoji: '👏' })).toMatchObject({
      code: 'not_member',
    });
  });
});
