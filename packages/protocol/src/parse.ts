import { ERROR_CODES, type ErrorCode } from '@bokstavsjakt/game-core';
import { z } from 'zod';
import { RealtimeEventSchema, type RealtimeEvent } from './events';
import { RPC, type RpcName, type RpcRequest, type RpcResponse } from './rpc';

/** Error codes of docs/API.md §5 (from game-core, so client, server and rules share one list). */
export const ErrorCodeSchema = z.enum(ERROR_CODES);

/** Thrown when data does not match the contract; `code` is always `invalid_payload`. */
export class ProtocolError extends Error {
  readonly code: ErrorCode = 'invalid_payload';
  readonly issues: z.core.$ZodIssue[];

  constructor(what: string, issues: z.core.$ZodIssue[]) {
    super(`invalid_payload: ${what}: ${z.prettifyError({ issues } as z.ZodError)}`);
    this.name = 'ProtocolError';
    this.issues = issues;
  }
}

function parseWith<S extends z.ZodType>(schema: S, data: unknown, what: string): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new ProtocolError(what, result.error.issues);
  return result.data;
}

/** Validates an RPC payload before sending (client) or on receipt (tests, Edge Functions). */
export function parseRpcRequest<N extends RpcName>(name: N, data: unknown): RpcRequest<N> {
  return parseWith(RPC[name].request, data, `${name} request`) as RpcRequest<N>;
}

/** Validates an RPC response. */
export function parseRpcResponse<N extends RpcName>(name: N, data: unknown): RpcResponse<N> {
  return parseWith(RPC[name].response, data, `${name} response`) as RpcResponse<N>;
}

/** Validates a realtime Broadcast message. */
export function parseRealtimeEvent(data: unknown): RealtimeEvent {
  return parseWith(RealtimeEventSchema, data, 'realtime event');
}

type Path = readonly PropertyKey[];

/**
 * A copy of `value` without `keys` on the object found at `path` (arrays and objects copied).
 * `path` comes from a zod issue, so every step along it is an object or an array.
 */
function withoutKeys(value: unknown, path: Path, keys: readonly string[]): unknown {
  const [head, ...rest] = path;
  if (Array.isArray(value)) {
    return value.map((item, i) => (i === head ? withoutKeys(item, rest, keys) : item));
  }
  const record = value as Record<PropertyKey, unknown>;
  if (head === undefined) {
    return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
  }
  return { ...record, [head]: withoutKeys(record[head], rest, keys) };
}

/**
 * Parses data the server sent (BJ-379, audit ARCH-1 / CORE-4 / REV-1): keys this client does not
 * know are dropped instead of failing, so an additive server change never breaks an installed app.
 * Anything else that does not match (a missing key, a wrong type, an unknown event type) still
 * fails. Requests stay strict (`parseRpcRequest`, NFR-SEC-9).
 */
export function safeParseTolerant<S extends z.ZodType>(
  schema: S,
  data: unknown,
): z.ZodSafeParseResult<z.output<S>> {
  const first = schema.safeParse(data);
  if (first.success) return first;
  const issues = first.error.issues;
  if (!issues.every((i) => i.code === 'unrecognized_keys')) return first;
  let stripped = data;
  for (const issue of issues) {
    stripped = withoutKeys(stripped, issue.path, (issue as { keys: string[] }).keys);
  }
  return schema.safeParse(stripped);
}

/** Reads an API error code from a Supabase error message; unknown text maps to null. */
export function toErrorCode(message: unknown): ErrorCode | null {
  const result = ErrorCodeSchema.safeParse(message);
  return result.success ? result.data : null;
}
