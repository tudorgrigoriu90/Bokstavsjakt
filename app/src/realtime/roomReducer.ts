import type { PlayerView, RealtimeEvent, RoomSnapshot } from '@bokstavsjakt/protocol';

import { clockOffsetMs } from './clock';

/** Chat lines kept in memory (the chat UI shows the latest; nothing is persisted). */
export const MAX_CHAT = 100;
/** Reactions kept for the floating-emoji animation. */
export const MAX_REACTIONS = 30;

export interface ChatEntry {
  userId: string;
  text: string | null;
  phraseId: string | null;
  sentAt: string;
}

export interface ReactionEntry {
  /** Local sequence number, unique per room session (React key). */
  seq: number;
  userId: string;
  emoji: string;
}

export interface RoomData {
  snapshot: RoomSnapshot;
  /** server − local clock, from the latest `serverNow` (BJ-159 AC4). */
  clockOffsetMs: number;
  chat: ChatEntry[];
  reactions: ReactionEntry[];
  reactionSeq: number;
  /** Set when a `player_left` says I was kicked (→ ErrorState `kicked`). */
  kicked: boolean;
}

export interface EventResult {
  data: RoomData;
  /** True when a version gap means the client must fetch `get_room_snapshot` (AC2). */
  resync: boolean;
}

/** A fresh room session from a full snapshot (join / create / get_room_snapshot). */
export function initRoom(snapshot: RoomSnapshot, localNowMs: number): RoomData {
  return {
    snapshot,
    clockOffsetMs: clockOffsetMs(snapshot.serverNow, localNowMs),
    chat: [],
    reactions: [],
    reactionSeq: 0,
    kicked: false,
  };
}

/**
 * Applies a full snapshot (RPC response). An answer older than what the channel already
 * delivered is ignored, so a slow `get_room_snapshot` cannot roll the room back.
 */
export function applySnapshot(
  data: RoomData,
  snapshot: RoomSnapshot,
  localNowMs: number,
): RoomData {
  if (snapshot.room.id !== data.snapshot.room.id) return initRoom(snapshot, localNowMs);
  if (snapshot.room.stateVersion < data.snapshot.room.stateVersion) return data;
  return {
    ...data,
    snapshot,
    clockOffsetMs: clockOffsetMs(snapshot.serverNow, localNowMs),
  };
}

/** `me` is not part of a broadcast snapshot; derive what changes deterministically. */
function carryMe(prev: RoomSnapshot, next: Omit<RoomSnapshot, 'me'>): RoomSnapshot['me'] {
  const sameRound = prev.round?.id === next.round?.id && prev.round !== null;
  const sameReview =
    sameRound && prev.round?.reviewCategoryIndex === next.round?.reviewCategoryIndex;
  return {
    userId: prev.me.userId,
    isHost: next.room.hostId === prev.me.userId,
    submitted: sameRound ? prev.me.submitted : false,
    reviewDoneForCurrent: sameReview ? prev.me.reviewDoneForCurrent : false,
  };
}

function upsertPlayer(players: PlayerView[], player: PlayerView): PlayerView[] {
  const i = players.findIndex((p) => p.userId === player.userId);
  if (i === -1) return [...players, player];
  return players.map((p, j) => (j === i ? player : p));
}

function withVersion(snapshot: RoomSnapshot, version: number): RoomSnapshot {
  return version === snapshot.room.stateVersion
    ? snapshot
    : { ...snapshot, room: { ...snapshot.room, stateVersion: version } };
}

/**
 * Pure reducer for one Broadcast event (docs/API.md §4, NFR-REL-2).
 *
 * Version rules (the server bumps `stateVersion` for state changes and player joins/leaves; other
 * events carry the current version):
 * - `state_changed` carries the whole public snapshot: applied when newer, ignored when ≤ known.
 * - every other event with a version below the known one is stale and ignored;
 * - an event more than one version ahead means something was missed → `resync`;
 * - `player_joined` / `player_left` may be one ahead (their own bump) or equal (sent right after
 *   a `state_changed`); both are applied idempotently.
 */
export function applyEvent(data: RoomData, event: RealtimeEvent, localNowMs: number): EventResult {
  const snap = data.snapshot;
  const known = snap.room.stateVersion;
  const v = event.stateVersion;
  if (event.roomId !== snap.room.id) return { data, resync: false };

  if (event.type === 'state_changed') {
    if (v <= known) return { data, resync: false };
    const next: RoomSnapshot = { ...event.payload, me: carryMe(snap, event.payload) };
    return {
      data: {
        ...data,
        snapshot: next,
        clockOffsetMs: clockOffsetMs(event.payload.serverNow, localNowMs),
      },
      resync: false,
    };
  }

  if (v < known) return { data, resync: false };
  if (v > known + 1) return { data, resync: true };
  // Only the version-bumping events may be one ahead; anything else means we missed one.
  const bumps = event.type === 'player_joined' || event.type === 'player_left';
  if (v === known + 1 && !bumps) return { data, resync: true };

  switch (event.type) {
    case 'player_joined':
      return {
        data: {
          ...data,
          snapshot: withVersion({ ...snap, players: upsertPlayer(snap.players, event.payload) }, v),
        },
        resync: false,
      };
    case 'player_left': {
      const { userId, reason } = event.payload;
      return {
        data: {
          ...data,
          snapshot: withVersion(
            { ...snap, players: snap.players.filter((p) => p.userId !== userId) },
            v,
          ),
          kicked: data.kicked || (reason === 'kicked' && userId === snap.me.userId),
        },
        resync: false,
      };
    }
    case 'stop_pressed': {
      if (!snap.round) return { data, resync: false };
      const round = {
        ...snap.round,
        stoppedBy: event.payload.userId,
        graceUntil: event.payload.graceUntil,
      };
      return { data: { ...data, snapshot: { ...snap, round } }, resync: false };
    }
    case 'review_progress': {
      const { categoryIndex, doneCount, eligible } = event.payload;
      const round = snap.round;
      if (!round || round.reviewCategoryIndex !== categoryIndex) return { data, resync: false };
      // Coalesced (≤ 10 per category): counts jump; never go backwards.
      const next = {
        ...round,
        reviewDoneCount: Math.max(round.reviewDoneCount, doneCount),
        eligibleReviewers: eligible,
      };
      return { data: { ...data, snapshot: { ...snap, round: next } }, resync: false };
    }
    case 'chat':
      return {
        data: { ...data, chat: [...data.chat, { ...event.payload }].slice(-MAX_CHAT) },
        resync: false,
      };
    case 'reaction': {
      const seq = data.reactionSeq + 1;
      return {
        data: {
          ...data,
          reactionSeq: seq,
          reactions: [...data.reactions, { seq, ...event.payload }].slice(-MAX_REACTIONS),
        },
        resync: false,
      };
    }
  }
}
