// BJ-241 · Room invite pushes (FR-101, ADR 0010), and friend requests (BJ-454): the logic of the push-sender Edge Function. It
// claims the queue (claim_push_outbox, service role), sends it through the Expo push service in
// chunks of 100 and forgets tokens Expo reports as DeviceNotRegistered (drop_push_token).
// Kept free of Deno APIs so Jest covers it; functions/push-sender/index.ts is the thin wiring.

import { PUSH_TEXT } from './push-text/index.gen.ts';
import type { PushText } from './push-text/types.ts';

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100;

export interface OutboxMessage {
  id: number;
  token: string;
  lang: string;
  payload: { kind?: unknown; code?: unknown; fromNickname?: unknown };
}

export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  data: { kind: 'room_invite'; code: string } | { kind: 'friend_request' };
  sound: 'default';
  channelId: 'invites';
}

export interface ExpoTicket {
  status?: unknown;
  details?: { error?: unknown };
}

export interface PushDeps {
  claim(): Promise<OutboxMessage[]>;
  send(messages: unknown[]): Promise<ExpoTicket[]>;
  dropToken(token: string): Promise<void>;
}

/**
 * The language whose text is used when the player's app language has none: the first of the
 * generated list, which is in registry order (the default country's language).
 */
const FALLBACK = Object.keys(PUSH_TEXT)[0] as string;

/**
 * The notification text in the player's app language (Swedish when unknown). The texts are one
 * file per language in `push-text/`; `push-text/index.gen.ts` lists them (BJ-425).
 */
export function pushText(
  lang: string,
  payload: OutboxMessage['payload'],
): { title: string; body: string } {
  const t = (Object.hasOwn(PUSH_TEXT, lang) ? PUSH_TEXT[lang] : PUSH_TEXT[FALLBACK]) as PushText;
  const nick = typeof payload.fromNickname === 'string' ? payload.fromNickname : null;
  if (payload.kind === 'friend_request') {
    return { title: t.requestTitle, body: t.request(nick ?? t.player) };
  }
  return { title: t.title, body: t.body(nick ?? t.friend, String(payload.code)) };
}

function pushData(payload: OutboxMessage['payload']): ExpoMessage['data'] | null {
  if (payload.kind === 'friend_request') return { kind: 'friend_request' };
  if (payload.kind === 'room_invite' && typeof payload.code === 'string') {
    return { kind: 'room_invite', code: payload.code };
  }
  return null;
}

/** Expo messages for the room invites and friend requests in the queue; anything else is skipped. */
export function toExpoMessages(messages: readonly OutboxMessage[]): ExpoMessage[] {
  return messages.flatMap((m) => {
    const data = pushData(m.payload);
    if (!data) return [];
    return [
      {
        to: m.token,
        ...pushText(m.lang, m.payload),
        data,
        sound: 'default' as const,
        channelId: 'invites' as const,
      },
    ];
  });
}

/** Sends everything queued; returns how many were sent and how many tokens were dropped. */
export async function drain(deps: PushDeps): Promise<{ sent: number; dropped: number }> {
  const messages = toExpoMessages(await deps.claim());
  let dropped = 0;
  for (let i = 0; i < messages.length; i += CHUNK) {
    const chunk = messages.slice(i, i + CHUNK);
    const tickets = await deps.send(chunk);
    for (const [k, ticket] of tickets.entries()) {
      const target = chunk[k];
      if (target && ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        await deps.dropToken(target.to);
        dropped++;
      }
    }
  }
  return { sent: messages.length, dropped };
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** PostgREST (service role) and Expo over HTTP. */
export function restDeps(supabaseUrl: string, serviceKey: string, fetchFn: FetchLike): PushDeps {
  const base = supabaseUrl.replace(/\/+$/u, '');
  const rpc = async (name: string, p: unknown): Promise<unknown> => {
    const res = await fetchFn(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p }),
    });
    if (!res.ok) throw new Error(`${name} failed: ${res.status}`);
    return res.json();
  };
  return {
    claim: async () => {
      const body = (await rpc('claim_push_outbox', {})) as { messages?: OutboxMessage[] };
      return body.messages ?? [];
    },
    send: async (messages) => {
      const res = await fetchFn(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(messages),
      });
      if (!res.ok) throw new Error(`Expo push failed: ${res.status}`);
      const body = (await res.json()) as { data?: ExpoTicket[] };
      return body.data ?? [];
    },
    dropToken: async (token) => {
      await rpc('drop_push_token', { token });
    },
  };
}
