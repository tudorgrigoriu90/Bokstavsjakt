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

/** Reads an API error code from a Supabase error message; unknown text maps to null. */
export function toErrorCode(message: unknown): ErrorCode | null {
  const result = ErrorCodeSchema.safeParse(message);
  return result.success ? result.data : null;
}
