import { ERROR_CODES, type ErrorCode } from '@bokstavsjakt/game-core';

/**
 * Client-side failure codes in addition to the server codes of docs/API.md §5:
 * - `network`: no connection / request did not reach the server
 * - `invalid_response`: the server answered with a shape the protocol schema rejects
 * - `unknown`: anything else (logged, shown as a generic error)
 */
export const CLIENT_ERROR_CODES = ['network', 'invalid_response', 'unknown'] as const;
export type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number];
export type ApiErrorCode = ErrorCode | ClientErrorCode;

export class ApiError extends Error {
  override name = 'ApiError';
  constructor(
    readonly code: ApiErrorCode,
    readonly detail: string | null = null,
  ) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

const SERVER_CODES: ReadonlySet<string> = new Set(ERROR_CODES);

export function isServerCode(code: string): code is ErrorCode {
  return SERVER_CODES.has(code);
}

const NETWORK_PATTERNS = [
  /network request failed/i,
  /failed to fetch/i,
  /fetch failed/i,
  /network ?error/i,
  /timeout/i,
  /load failed/i,
];

/** True for errors that mean "could not reach the server". */
export function isNetworkMessage(message: string): boolean {
  return NETWORK_PATTERNS.some((re) => re.test(message));
}

/** Converts anything thrown or returned by supabase-js into an ApiError. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : String(err);
  const detail =
    err && typeof err === 'object' && 'details' in err && (err as { details: unknown }).details
      ? String((err as { details: unknown }).details)
      : null;
  if (isServerCode(message)) return new ApiError(message, detail);
  if (isNetworkMessage(message)) return new ApiError('network', message);
  return new ApiError('unknown', message);
}
