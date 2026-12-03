import type { SupabaseClient } from '@supabase/supabase-js';

import { supabaseRoomChannel } from './supabaseChannel';

describe('supabaseRoomChannel', () => {
  it('opens a private channel and unwraps broadcast payloads', () => {
    let onBroadcast: (m: { payload?: unknown }) => void = () => undefined;
    let onSubscribe: (s: string) => void = () => undefined;
    interface Chain {
      on: (type: string, filter: object, cb: typeof onBroadcast) => Chain;
      subscribe: (cb: typeof onSubscribe) => Chain;
    }
    const channel: Chain = {
      on: jest.fn((_type: string, filter: object, cb: typeof onBroadcast) => {
        expect(filter).toEqual({ event: '*' });
        onBroadcast = cb;
        return channel;
      }),
      subscribe: jest.fn((cb: typeof onSubscribe) => {
        onSubscribe = cb;
        return channel;
      }),
    };
    const client = {
      channel: jest.fn(() => channel),
      removeChannel: jest.fn(async () => 'ok'),
    };
    const open = supabaseRoomChannel(client as unknown as SupabaseClient);
    const ch = open('room:abc');
    expect(client.channel).toHaveBeenCalledWith('room:abc', { config: { private: true } });
    const onMessage = jest.fn();
    const onStatus = jest.fn();
    ch.subscribe(onMessage, onStatus);
    onBroadcast({ payload: { type: 'reaction' } });
    expect(onMessage).toHaveBeenCalledWith({ type: 'reaction' });
    onSubscribe('SUBSCRIBED');
    expect(onStatus).toHaveBeenCalledWith('SUBSCRIBED');
    ch.close();
    expect(client.removeChannel).toHaveBeenCalledWith(channel);
  });
});
