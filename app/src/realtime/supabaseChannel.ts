import type { SupabaseClient } from '@supabase/supabase-js';

import type { ChannelStatus, RoomChannel } from './roomConnection';

/**
 * Adapts a supabase-js private Broadcast channel to `RoomChannel`. The server sends with
 * `realtime.send(envelope, type, topic, true)`, so every message's `payload` is the
 * `{ type, roomId, stateVersion, payload }` envelope.
 */
export function supabaseRoomChannel(client: SupabaseClient): (topic: string) => RoomChannel {
  return (topic) => {
    const channel = client.channel(topic, { config: { private: true } });
    return {
      subscribe(onMessage, onStatus) {
        channel
          .on('broadcast', { event: '*' }, (message: { payload?: unknown }) =>
            onMessage(message.payload),
          )
          .subscribe((status: string) => onStatus(status as ChannelStatus));
      },
      close() {
        void client.removeChannel(channel);
      },
    };
  };
}
