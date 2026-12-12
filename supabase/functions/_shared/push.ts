// BJ-241 · Room invite pushes (FR-101, ADR 0010), and friend requests (BJ-454): the logic of the push-sender Edge Function. It
// claims the queue (claim_push_outbox, service role), sends it through the Expo push service in
// chunks of 100 and forgets tokens Expo reports as DeviceNotRegistered (drop_push_token).
// Kept free of Deno APIs so Jest covers it; functions/push-sender/index.ts is the thin wiring.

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

const TEXT: Record<
  string,
  {
    title: string;
    friend: string;
    body: (n: string, c: string) => string;
    requestTitle: string;
    player: string;
    request: (n: string) => string;
  }
> = {
  sv: {
    title: 'Inbjudan i Kubi',
    friend: 'En vän',
    body: (n, c) => `${n} bjuder in dig till rum ${c}`,
    requestTitle: 'Ny vänförfrågan',
    player: 'En spelare',
    request: (n) => `${n} vill bli din vän i Kubi`,
  },
  en: {
    title: 'Kubi invite',
    friend: 'A friend',
    body: (n, c) => `${n} invites you to room ${c}`,
    requestTitle: 'New friend request',
    player: 'A player',
    request: (n) => `${n} wants to be your friend in Kubi`,
  },
  ro: {
    title: 'Invitație în Kubi',
    friend: 'Un prieten',
    body: (n, c) => `${n} te invită în camera ${c}`,
    requestTitle: 'Cerere de prietenie nouă',
    player: 'Un jucător',
    request: (n) => `${n} vrea să fie prietenul tău în Kubi`,
  },
};

/** The notification text in the player's app language (Swedish when unknown). */
export function pushText(
  lang: string,
  payload: OutboxMessage['payload'],
): { title: string; body: string } {
  const t = TEXT[lang] ?? (TEXT.sv as (typeof TEXT)[string]);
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
