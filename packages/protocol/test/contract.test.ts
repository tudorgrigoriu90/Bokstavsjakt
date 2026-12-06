import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ERROR_CODES,
  FREE_MAX_PLAYERS,
  REVIEW_TIMERS,
  ROOM_STATES,
  STOP_RULES,
  TIME_PRESET_KEYS,
} from '@bokstavsjakt/game-core';
import {
  ErrorCodeSchema,
  EVENT_TYPES,
  parseRealtimeEvent,
  parseRpcRequest,
  parseRpcResponse,
  protocolJsonSchema,
  PROTOCOL_VERSION,
  ProtocolError,
  RoomSettingsSchema,
  RPC,
  RPC_NAMES,
  toErrorCode,
  type RpcName,
} from '../src';

const FIXTURES = join(__dirname, '..', 'fixtures');
const API_MD = readFileSync(join(__dirname, '..', '..', '..', 'docs', 'API.md'), 'utf8');

interface Cases {
  valid: unknown[];
  invalid: unknown[];
}
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

/** RPC names from the docs/API.md §3 table (first column, in backticks). */
function documentedRpcs(): string[] {
  const section = API_MD.split('## 3. RPCs')[1]?.split('## 4.')[0] ?? '';
  return [...section.matchAll(/^\| `([a-z_]+)`/gmu)].map((m) => m[1] as string);
}

/** Event types from the docs/API.md §4 table. */
function documentedEvents(): string[] {
  const section = API_MD.split('## 4. Realtime')[1]?.split('## 5.')[0] ?? '';
  return [...section.matchAll(/^\| `([a-z_]+)`/gmu)]
    .map((m) => m[1] as string)
    .filter((name) => name !== 'type'); // table header
}

describe('contract coverage', () => {
  it('has request and response schemas for every RPC in docs/API.md §3', () => {
    expect([...RPC_NAMES].sort()).toEqual(documentedRpcs().sort());
  });

  it('has a schema for every realtime event in docs/API.md §4', () => {
    expect([...EVENT_TYPES].sort()).toEqual(documentedEvents().sort());
  });

  it('has a fixture file for every RPC and every event', () => {
    const rpcFiles = readdirSync(join(FIXTURES, 'rpc')).map((f) => f.replace(/\.json$/u, ''));
    const eventFiles = readdirSync(join(FIXTURES, 'events')).map((f) => f.replace(/\.json$/u, ''));
    expect(rpcFiles.sort()).toEqual([...RPC_NAMES].sort());
    expect(eventFiles.sort()).toEqual([...EVENT_TYPES].sort());
  });

  it('documents the protocol version', () => {
    expect(API_MD).toContain(`\`PROTOCOL_VERSION = ${PROTOCOL_VERSION}\``);
  });
});

describe.each(RPC_NAMES.map((n) => [n] as const))('RPC %s', (name: RpcName) => {
  const fixture = readJson<{ request: Cases; response: Cases }>(
    join(FIXTURES, 'rpc', `${name}.json`),
  );

  it('has valid and invalid fixtures for request and response', () => {
    for (const side of [fixture.request, fixture.response]) {
      expect(side.valid.length).toBeGreaterThan(0);
      expect(side.invalid.length).toBeGreaterThan(0);
    }
  });

  it.each(fixture.request.valid.map((v, i) => [i, v] as const))('accepts request %i', (_i, v) => {
    expect(parseRpcRequest(name, v)).toEqual(v);
  });

  it.each(fixture.request.invalid.map((v, i) => [i, v] as const))(
    'rejects request %i with invalid_payload',
    (_i, v) => {
      expect(() => parseRpcRequest(name, v)).toThrow(ProtocolError);
    },
  );

  it.each(fixture.response.valid.map((v, i) => [i, v] as const))('accepts response %i', (_i, v) => {
    expect(parseRpcResponse(name, v)).toEqual(v);
  });

  it.each(fixture.response.invalid.map((v, i) => [i, v] as const))(
    'rejects response %i',
    (_i, v) => {
      expect(() => parseRpcResponse(name, v)).toThrow(ProtocolError);
    },
  );
});

describe.each(EVENT_TYPES.map((t) => [t] as const))('event %s', (type) => {
  const fixture = readJson<Cases>(join(FIXTURES, 'events', `${type}.json`));

  it.each(fixture.valid.map((v, i) => [i, v] as const))('accepts message %i', (_i, v) => {
    expect(parseRealtimeEvent(v)).toEqual(v);
  });

  it.each(fixture.invalid.map((v, i) => [i, v] as const))('rejects message %i', (_i, v) => {
    expect(() => parseRealtimeEvent(v)).toThrow(ProtocolError);
  });
});

describe('ProtocolError', () => {
  it('carries invalid_payload, the issues and a readable message', () => {
    try {
      parseRpcRequest('leave_room', { roomId: ROOMLESS, extra: 1 });
      throw new Error('expected a ProtocolError');
    } catch (e) {
      expect(e).toBeInstanceOf(ProtocolError);
      const err = e as ProtocolError;
      expect(err.code).toBe('invalid_payload');
      expect(err.issues.length).toBeGreaterThan(0);
      expect(err.message).toMatch(/^invalid_payload: leave_room request/u);
    }
  });
});
const ROOMLESS = 'not-a-uuid';

describe('shared constants come from game-core', () => {
  it('error codes', () => {
    expect(ErrorCodeSchema.options).toEqual([...ERROR_CODES]);
    expect(toErrorCode('room_full')).toBe('room_full');
    expect(toErrorCode('something else')).toBeNull();
    expect(toErrorCode(undefined)).toBeNull();
  });

  it('settings enums and limits', () => {
    const shape = RoomSettingsSchema.shape;
    expect(shape.timePreset.options).toEqual(TIME_PRESET_KEYS);
    expect(shape.stopRule.options).toEqual([...STOP_RULES]);
    expect([...shape.reviewTimer.values].sort()).toEqual([...REVIEW_TIMERS].sort());
    expect(FREE_MAX_PLAYERS).toBe(10);
  });

  it('room states', () => {
    const snapshotRoom = RPC.get_room_snapshot.response.shape.room.shape.state;
    expect(snapshotRoom.options).toEqual([...ROOM_STATES]);
  });
});

describe('strict payloads (NFR-SEC-9, BJ-316)', () => {
  /** Paths of object schemas with named properties that accept unknown keys. */
  function looseObjects(node: unknown, path: string): string[] {
    if (Array.isArray(node)) return node.flatMap((n, i) => looseObjects(n, `${path}[${i}]`));
    if (node === null || typeof node !== 'object') return [];
    const o = node as Record<string, unknown>;
    const own = 'properties' in o && o['additionalProperties'] !== false ? [path] : [];
    return [...own, ...Object.entries(o).flatMap(([k, v]) => looseObjects(v, `${path}.${k}`))];
  }

  it('every object in every RPC request, response and realtime event rejects unknown keys', () => {
    expect(looseObjects(protocolJsonSchema(), '$')).toEqual([]);
  });
});
