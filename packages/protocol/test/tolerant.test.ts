import { RealtimeEventSchema, RPC, safeParseTolerant } from '../src';

// BJ-379 (audit ARCH-1, CORE-4, REV-1): an installed app must survive additive server changes.
const snapshotFixture = (): Record<string, unknown> =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  structuredClone(require('../fixtures/rpc/get_room_snapshot.json').response.valid[0]);

describe('safeParseTolerant (BJ-379)', () => {
  it('drops unknown keys at any depth and keeps the rest', () => {
    const data = snapshotFixture();
    const room = data.room as Record<string, unknown>;
    data.futureField = 1;
    room.somethingNew = true;
    (room.settings as Record<string, unknown>).newSetting = 'x';
    const strict = RPC.get_room_snapshot.response.safeParse(data);
    expect(strict.success).toBe(false);
    const r = safeParseTolerant(RPC.get_room_snapshot.response, data);
    expect(r.success).toBe(true);
    expect(r.success && 'futureField' in r.data).toBe(false);
    expect(r.success && 'somethingNew' in r.data.room).toBe(false);
    // The input is not changed.
    expect(room.somethingNew).toBe(true);
  });

  it('still fails when a required key is missing, even with unknown keys around', () => {
    const data = snapshotFixture();
    delete (data.room as Record<string, unknown>).code;
    expect(safeParseTolerant(RPC.get_room_snapshot.response, data).success).toBe(false);
    data.extra = true;
    expect(safeParseTolerant(RPC.get_room_snapshot.response, data).success).toBe(false);
  });

  it('accepts a valid answer as is', () => {
    expect(safeParseTolerant(RPC.set_report.response, { ok: true })).toEqual({
      success: true,
      data: { ok: true },
    });
  });

  it('ignores an unknown event type (it fails, so the client drops it) and tolerates new payload keys', () => {
    expect(
      safeParseTolerant(RealtimeEventSchema, {
        type: 'confetti',
        roomId: '0f8fad5b-d9cb-469f-a165-70867728950e',
        stateVersion: 1,
        payload: {},
      }).success,
    ).toBe(false);
    const known = {
      type: 'review_progress',
      roomId: '0f8fad5b-d9cb-469f-a165-70867728950e',
      stateVersion: 5,
      sentAt: 'later',
      payload: { categoryIndex: 0, doneCount: 1, eligible: 3, newKey: 'x' },
    };
    expect(RealtimeEventSchema.safeParse(known).success).toBe(false);
    expect(safeParseTolerant(RealtimeEventSchema, known).success).toBe(true);
  });

  it('copes with unknown keys inside arrays', () => {
    const data = snapshotFixture();
    const players = data.players as Record<string, unknown>[];
    (players[0] as Record<string, unknown>).badge = 'gold';
    expect(safeParseTolerant(RPC.get_room_snapshot.response, data).success).toBe(true);
  });
});
