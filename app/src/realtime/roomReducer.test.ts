import {
  BASE_SNAPSHOT,
  ME,
  NEWCOMER,
  OTHER,
  publicSnapshot,
  roomEvent,
  testPlayer,
  testSnapshot,
} from '../../test/room';
import { applyEvent, applySnapshot, initRoom, MAX_CHAT, MAX_REACTIONS } from './roomReducer';

// The fixture's serverNow is 18:00:00Z; the device is 2 s behind.
const LOCAL = Date.parse('2026-12-01T17:59:58.000Z');
const V = BASE_SNAPSHOT.room.stateVersion;

const start = () => initRoom(BASE_SNAPSHOT, LOCAL);

describe('initRoom / applySnapshot', () => {
  it('stores the snapshot and the clock offset', () => {
    const data = start();
    expect(data.snapshot).toBe(BASE_SNAPSHOT);
    expect(data.clockOffsetMs).toBe(2000);
    expect(data.chat).toEqual([]);
    expect(data.kicked).toBe(false);
  });

  it('ignores an older snapshot and accepts the same or newer one', () => {
    const data = start();
    const older = testSnapshot({ room: { stateVersion: V - 1 } });
    expect(applySnapshot(data, older, LOCAL)).toBe(data);
    const same = testSnapshot({ me: { submitted: true } });
    expect(applySnapshot(data, same, LOCAL).snapshot.me.submitted).toBe(true);
  });

  it('starts over for another room', () => {
    const data = { ...start(), kicked: true };
    const other = testSnapshot({ room: { id: 'aaaaaaaa-0000-4000-8000-000000000000' } });
    const next = applySnapshot(data, other, LOCAL);
    expect(next.snapshot).toBe(other);
    expect(next.kicked).toBe(false);
  });
});

describe('applyEvent: versions (AC2)', () => {
  it('applies a newer state_changed and keeps `me`', () => {
    const data = start();
    const next = testSnapshot({
      serverNow: '2026-12-01T18:00:05.000Z',
      room: { stateVersion: V + 1, state: 'COLLECTING' },
    });
    const r = applyEvent(data, roomEvent('state_changed', V + 1, publicSnapshot(next)), LOCAL);
    expect(r.resync).toBe(false);
    expect(r.data.snapshot.room.state).toBe('COLLECTING');
    expect(r.data.snapshot.me).toEqual(BASE_SNAPSHOT.me);
    expect(r.data.clockOffsetMs).toBe(7000);
  });

  it('applies a state_changed that jumps several versions (it is a full snapshot)', () => {
    const next = testSnapshot({ room: { stateVersion: V + 5 } });
    const r = applyEvent(start(), roomEvent('state_changed', V + 5, publicSnapshot(next)), LOCAL);
    expect(r.resync).toBe(false);
    expect(r.data.snapshot.room.stateVersion).toBe(V + 5);
  });

  it.each([V, V - 1])('ignores a state_changed at version %i', (v) => {
    const data = start();
    const old = testSnapshot({ room: { stateVersion: v, state: 'LOBBY' } });
    const r = applyEvent(data, roomEvent('state_changed', v, publicSnapshot(old)), LOCAL);
    expect(r).toEqual({ data, resync: false });
  });

  it('ignores stale small events', () => {
    const data = start();
    const r = applyEvent(data, roomEvent('player_joined', V - 1, testPlayer(NEWCOMER)), LOCAL);
    expect(r).toEqual({ data, resync: false });
  });

  it('requests a snapshot on a gap', () => {
    const data = start();
    expect(
      applyEvent(data, roomEvent('player_joined', V + 2, testPlayer(NEWCOMER)), LOCAL),
    ).toEqual({ data, resync: true });
  });

  it('requests a snapshot when a non-bumping event is one ahead (missed state_changed)', () => {
    const data = start();
    const ev = roomEvent('stop_pressed', V + 1, {
      userId: OTHER,
      nickname: 'Kalle',
      graceUntil: '2026-12-01T18:00:10.000Z',
    });
    expect(applyEvent(data, ev, LOCAL)).toEqual({ data, resync: true });
  });

  it('ignores events for another room', () => {
    const data = start();
    const ev = roomEvent(
      'chat',
      V,
      { userId: OTHER, text: 'Hej', phraseId: null, sentAt: 'x' },
      'other',
    );
    expect(applyEvent(data, ev, LOCAL)).toEqual({ data, resync: false });
  });
});

describe('applyEvent: me across state changes', () => {
  const base = () =>
    initRoom(
      testSnapshot({
        me: { submitted: true, reviewDoneForCurrent: true },
        round: BASE_SNAPSHOT.round && { ...BASE_SNAPSHOT.round, reviewCategoryIndex: 0 },
      }),
      LOCAL,
    );

  it('keeps my flags while the round and review category are the same', () => {
    const data = base();
    const next = {
      ...publicSnapshot(data.snapshot),
      room: { ...data.snapshot.room, stateVersion: V + 1 },
    };
    const r = applyEvent(data, roomEvent('state_changed', V + 1, next), LOCAL);
    expect(r.data.snapshot.me.submitted).toBe(true);
    expect(r.data.snapshot.me.reviewDoneForCurrent).toBe(true);
  });

  it('resets reviewDoneForCurrent when the review moves to the next category', () => {
    const data = base();
    const round = data.snapshot.round && { ...data.snapshot.round, reviewCategoryIndex: 1 };
    const next = {
      ...publicSnapshot(data.snapshot),
      round,
      room: { ...data.snapshot.room, stateVersion: V + 1 },
    };
    const r = applyEvent(data, roomEvent('state_changed', V + 1, next), LOCAL);
    expect(r.data.snapshot.me.submitted).toBe(true);
    expect(r.data.snapshot.me.reviewDoneForCurrent).toBe(false);
  });

  it('resets both flags for a new round and recomputes isHost', () => {
    const data = base();
    const round = data.snapshot.round && {
      ...data.snapshot.round,
      id: 'd3e4f5a6-b7c8-4d9e-8f0a-1b2c3d4e5f6a',
      number: 3,
    };
    const next = {
      ...publicSnapshot(data.snapshot),
      round,
      room: { ...data.snapshot.room, stateVersion: V + 1, hostId: OTHER },
    };
    const r = applyEvent(data, roomEvent('state_changed', V + 1, next), LOCAL);
    expect(r.data.snapshot.me).toEqual({
      userId: ME,
      isHost: false,
      submitted: false,
      reviewDoneForCurrent: false,
    });
  });

  it('resets the flags when there is no round', () => {
    const data = initRoom(testSnapshot({ round: null, me: { submitted: true } }), LOCAL);
    const next = {
      ...publicSnapshot(data.snapshot),
      room: { ...data.snapshot.room, stateVersion: V + 1 },
    };
    expect(
      applyEvent(data, roomEvent('state_changed', V + 1, next), LOCAL).data.snapshot.me.submitted,
    ).toBe(false);
  });
});

describe('applyEvent: players', () => {
  it('adds a joining player at the next version and updates a rejoin in place', () => {
    const r1 = applyEvent(start(), roomEvent('player_joined', V + 1, testPlayer(NEWCOMER)), LOCAL);
    expect(r1.data.snapshot.players.map((p) => p.userId)).toEqual([ME, OTHER, NEWCOMER]);
    expect(r1.data.snapshot.room.stateVersion).toBe(V + 1);
    const again = testPlayer(NEWCOMER, 'Ny igen');
    const r2 = applyEvent(r1.data, roomEvent('player_joined', V + 1, again), LOCAL);
    expect(r2.data.snapshot.players).toHaveLength(3);
    expect(r2.data.snapshot.players[2]?.nickname).toBe('Ny igen');
  });

  it('removes a leaving player, also when sent right after a state_changed (same version)', () => {
    const r1 = applyEvent(
      start(),
      roomEvent('player_left', V + 1, { userId: OTHER, reason: 'left' }),
      LOCAL,
    );
    expect(r1.data.snapshot.players.map((p) => p.userId)).toEqual([ME]);
    const r2 = applyEvent(
      r1.data,
      roomEvent('player_left', V + 1, { userId: OTHER, reason: 'left' }),
      LOCAL,
    );
    expect(r2.data.snapshot.players.map((p) => p.userId)).toEqual([ME]);
    expect(r2.data.kicked).toBe(false);
  });

  it('flags me as kicked', () => {
    const r = applyEvent(
      start(),
      roomEvent('player_left', V, { userId: ME, reason: 'kicked' }),
      LOCAL,
    );
    expect(r.data.kicked).toBe(true);
    const other = applyEvent(
      start(),
      roomEvent('player_left', V, { userId: OTHER, reason: 'kicked' }),
      LOCAL,
    );
    expect(other.data.kicked).toBe(false);
  });
});

describe('applyEvent: round events', () => {
  it('records STOPP on the round', () => {
    const ev = roomEvent('stop_pressed', V, {
      userId: OTHER,
      nickname: 'Kalle',
      graceUntil: '2026-12-01T18:00:10.000Z',
    });
    const r = applyEvent(start(), ev, LOCAL);
    expect(r.data.snapshot.round?.stoppedBy).toBe(OTHER);
    expect(r.data.snapshot.round?.graceUntil).toBe('2026-12-01T18:00:10.000Z');
    const noRound = initRoom(testSnapshot({ round: null }), LOCAL);
    expect(applyEvent(noRound, ev, LOCAL).data).toBe(noRound);
  });

  it('takes coalesced review progress that jumps, never going back', () => {
    const data = initRoom(
      testSnapshot({
        round: BASE_SNAPSHOT.round && {
          ...BASE_SNAPSHOT.round,
          reviewCategoryIndex: 2,
          eligibleReviewers: 40,
        },
      }),
      LOCAL,
    );
    const p = (doneCount: number, categoryIndex = 2) =>
      roomEvent('review_progress', V, { categoryIndex, doneCount, eligible: 40 });
    const r1 = applyEvent(data, p(12), LOCAL);
    expect(r1.data.snapshot.round?.reviewDoneCount).toBe(12);
    const r2 = applyEvent(r1.data, p(8), LOCAL);
    expect(r2.data.snapshot.round?.reviewDoneCount).toBe(12);
    const r3 = applyEvent(r2.data, p(40), LOCAL);
    expect(r3.data.snapshot.round?.reviewDoneCount).toBe(40);
    expect(applyEvent(r3.data, p(4, 1), LOCAL).data).toBe(r3.data);
    const noRound = initRoom(testSnapshot({ round: null }), LOCAL);
    expect(applyEvent(noRound, p(4), LOCAL).data).toBe(noRound);
  });

  it('keeps a bounded chat log and reaction list', () => {
    let data = start();
    for (let i = 0; i < MAX_CHAT + 5; i++) {
      data = applyEvent(
        data,
        roomEvent('chat', V, { userId: OTHER, text: `rad ${i}`, phraseId: null, sentAt: 't' }),
        LOCAL,
      ).data;
    }
    expect(data.chat).toHaveLength(MAX_CHAT);
    expect(data.chat[0]?.text).toBe('rad 5');
    for (let i = 0; i < MAX_REACTIONS + 2; i++) {
      data = applyEvent(data, roomEvent('reaction', V, { userId: OTHER, emoji: '🎉' }), LOCAL).data;
    }
    expect(data.reactions).toHaveLength(MAX_REACTIONS);
    expect(data.reactions.at(-1)?.seq).toBe(MAX_REACTIONS + 2);
  });
});
