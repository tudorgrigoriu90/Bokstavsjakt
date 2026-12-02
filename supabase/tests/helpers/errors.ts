import type { TestDb } from './testdb';

/** An RPC failure with its `detail` parsed as JSON (null when the RPC gave none). */
export interface ParsedError {
  code: string;
  detail: unknown;
}

/** Calls an RPC that must fail; returns its code and parsed detail. */
export async function failure(
  db: TestDb,
  uid: string,
  rpc: string,
  p: unknown = {},
): Promise<ParsedError> {
  const e = await db.rpcError(uid, rpc, p);
  return {
    code: e.code,
    detail: e.detail === undefined ? null : (JSON.parse(e.detail) as unknown),
  };
}
