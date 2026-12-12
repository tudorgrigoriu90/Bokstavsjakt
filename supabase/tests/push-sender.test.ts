import {
  drain,
  EXPO_PUSH_URL,
  pushText,
  restDeps,
  toExpoMessages,
} from '../functions/_shared/push';
import type { ExpoTicket, OutboxMessage, PushDeps } from '../functions/_shared/push';
import { PUSH_TEXT } from '../functions/_shared/push-text/index.gen';

/** BJ-241 · The push-sender Edge Function logic, with a mocked Expo push service. */
const msg = (id: number, over: Partial<OutboxMessage> = {}): OutboxMessage => ({
  id,
  token: `ExponentPushToken[t${id}]`,
  lang: 'sv',
  payload: { kind: 'room_invite', code: 'ABC234', fromNickname: 'Alva' },
  ...over,
});

describe('pushText', () => {
  it('writes the invite in the player’s app language', () => {
    const p = { kind: 'room_invite', code: 'ABC234', fromNickname: 'Alva' };
    expect(pushText('sv', p)).toEqual({
      title: 'Inbjudan i Kubi',
      body: 'Alva bjuder in dig till rum ABC234',
    });
    expect(pushText('en', p).body).toBe('Alva invites you to room ABC234');
    expect(pushText('ro', p).body).toBe('Alva te invită în camera ABC234');
    // Unknown language → Swedish; no nickname → a neutral word.
    expect(pushText('xx', { ...p, fromNickname: null }).body).toBe(
      'En vän bjuder in dig till rum ABC234',
    );
  });

  it.each(Object.entries(PUSH_TEXT))(
    'has a complete invite and friend request text in %s',
    (_lang, text) => {
      expect(text.title).not.toBe('');
      expect(text.friend).not.toBe('');
      const body = text.body('Alva', 'ABC234');
      expect(body).toContain('Alva');
      expect(body).toContain('ABC234');
      expect(text.requestTitle).not.toBe('');
      expect(text.player).not.toBe('');
      expect(text.request('Alva')).toContain('Alva');
    },
  );
});

describe('friend request push (BJ-454)', () => {
  it('says who wants to be friends and opens the friends list', () => {
    const p = { kind: 'friend_request', fromNickname: 'Alva' };
    expect(pushText('sv', p)).toEqual({
      title: 'Ny vänförfrågan',
      body: 'Alva vill bli din vän i Kubi',
    });
    expect(pushText('en', p).body).toBe('Alva wants to be your friend in Kubi');
    expect(pushText('ro', { ...p, fromNickname: null }).body).toBe(
      'Cineva ți-a trimis o cerere de prietenie în Kubi',
    );
    expect(toExpoMessages([msg(7, { payload: p })])).toEqual([
      {
        to: 'ExponentPushToken[t7]',
        title: 'Ny vänförfrågan',
        body: 'Alva vill bli din vän i Kubi',
        data: { kind: 'friend_request' },
        sound: 'default',
        channelId: 'invites',
      },
    ]);
  });
});

describe('toExpoMessages', () => {
  it('builds Expo messages that open the invite', () => {
    expect(toExpoMessages([msg(1)])).toEqual([
      {
        to: 'ExponentPushToken[t1]',
        title: 'Inbjudan i Kubi',
        body: 'Alva bjuder in dig till rum ABC234',
        data: { kind: 'room_invite', code: 'ABC234' },
        sound: 'default',
        channelId: 'invites',
      },
    ]);
  });

  it('skips payloads it does not know', () => {
    expect(toExpoMessages([msg(1, { payload: { kind: 'other' } })])).toEqual([]);
    expect(toExpoMessages([msg(1, { payload: { kind: 'room_invite' } })])).toEqual([]);
  });
});

describe('drain', () => {
  const deps = (
    claimed: OutboxMessage[],
    tickets: ExpoTicket[][],
  ): PushDeps & { sent: unknown[][] } => {
    const sent: unknown[][] = [];
    return {
      sent,
      claim: jest.fn(async () => claimed),
      send: jest.fn(async (m: unknown[]) => {
        sent.push(m);
        return tickets.shift() ?? [];
      }),
      dropToken: jest.fn(async () => undefined),
    };
  };

  it('sends in chunks of 100 and forgets unregistered devices', async () => {
    const claimed = Array.from({ length: 101 }, (_, i) => msg(i + 1));
    const d = deps(claimed, [
      [
        { status: 'ok' },
        { status: 'error', details: { error: 'DeviceNotRegistered' } },
        { status: 'error', details: { error: 'MessageRateExceeded' } },
        { status: 'error' },
      ],
      [{ status: 'ok' }],
    ]);
    expect(await drain(d)).toEqual({ sent: 101, dropped: 1 });
    expect(d.sent.map((c) => c.length)).toEqual([100, 1]);
    expect(d.dropToken).toHaveBeenCalledWith('ExponentPushToken[t2]');
  });

  it('does nothing on an empty queue', async () => {
    const d = deps([], []);
    expect(await drain(d)).toEqual({ sent: 0, dropped: 0 });
    expect(d.send).not.toHaveBeenCalled();
  });
});

describe('restDeps', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

  it('claims, sends to Expo and drops tokens with the service role', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(ok({ messages: [msg(1)] }))
      .mockResolvedValueOnce(ok({ data: [{ status: 'ok' }] }))
      .mockResolvedValueOnce(ok({ ok: true }));
    const d = restDeps('https://x.supabase.co/', 'svc', fetchFn);
    expect(await d.claim()).toEqual([msg(1)]);
    expect(fetchFn).toHaveBeenLastCalledWith(
      'https://x.supabase.co/rest/v1/rpc/claim_push_outbox',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ p: {} }) }),
    );
    expect(await d.send([{ to: 'x' }])).toEqual([{ status: 'ok' }]);
    expect(fetchFn).toHaveBeenLastCalledWith(
      EXPO_PUSH_URL,
      expect.objectContaining({ body: JSON.stringify([{ to: 'x' }]) }),
    );
    await d.dropToken('ExponentPushToken[t1]');
    expect(fetchFn).toHaveBeenLastCalledWith(
      'https://x.supabase.co/rest/v1/rpc/drop_push_token',
      expect.objectContaining({ body: JSON.stringify({ p: { token: 'ExponentPushToken[t1]' } }) }),
    );
  });

  it('throws on HTTP errors and tolerates odd bodies', async () => {
    const bad = { ok: false, status: 500, json: async () => ({}) };
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(bad)
      .mockResolvedValueOnce(bad)
      .mockResolvedValueOnce(bad)
      .mockResolvedValueOnce(ok({}))
      .mockResolvedValueOnce(ok({}));
    const d = restDeps('https://x.supabase.co', 'svc', fetchFn);
    await expect(d.claim()).rejects.toThrow('claim_push_outbox failed: 500');
    await expect(d.send([])).rejects.toThrow('Expo push failed: 500');
    await expect(d.dropToken('t')).rejects.toThrow('drop_push_token failed: 500');
    expect(await d.claim()).toEqual([]);
    expect(await d.send([])).toEqual([]);
  });
});
