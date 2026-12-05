import type { SupabaseClient } from '@supabase/supabase-js';

import type { ChannelStatus, RoomChannel } from './roomConnection';

/**
 * Supabase Realtime adds the message's own `id` to every `realtime.send` payload. The protocol
 * envelope is strict (unknown keys are rejected), so that transport key is removed here, before
 * the event is validated; otherwise every room event would be dropped.
 */
function withoutTransportId(payload: unknown): unknown {
  if (typeof payload !== 'object' || payload === null || !('id' in payload)) return payload;
  const { id: _id, ...envelope } = payload as Record<string, unknown>;
  return envelope;
}

/**
 * Adapts a supabase-js private Broadcast channel to `RoomChannel`. The server sends with
 * `realtime.send(envelope, type, topic, true)`, so every message's `payload` is the
 * `{ type, roomId, stateVersion, payload }` envelope (plus Realtime's `id`, removed above).
 */
export function supabaseRoomChannel(client: SupabaseClient): (topic: string) => RoomChannel {
  return (topic) => {
    const channel = client.channel(topic, { config: { private: true } });
    return {
      subscribe(onMessage, onStatus) {
        channel
          .on('broadcast', { event: '*' }, (message: { payload?: unknown }) =>
            onMessage(withoutTransportId(message.payload)),
          )
          .subscribe((status: string) => onStatus(status as ChannelStatus));
      },
      close() {
        void client.removeChannel(channel);
      },
    };
  };
}
