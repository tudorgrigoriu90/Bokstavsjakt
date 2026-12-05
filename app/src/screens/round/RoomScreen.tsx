import { Screen } from '@/components/Screen';
import { StateScreen } from '@/components/StateScreen';
import { Text } from '@/components/Text';
import { ChatPanel } from '@/screens/chat/ChatPanel';
import { useT } from '@/i18n';
import { ErrorState } from '@/screens/errors/ErrorState';
import { useRoom, useRoomConnection } from '@/stores/room';

import { RoundScreen } from './RoundScreen';

export interface RoomScreenProps {
  roomId: string | null;
}

/**
 * Minimal room router (`/room/[id]`): connects once, shows the error state when the room is gone,
 * the lobby while in LOBBY (APP-C replaces the placeholder) and `RoundScreen` for every other
 * state.
 */
export function RoomScreen({ roomId }: RoomScreenProps) {
  const t = useT();
  useRoomConnection(roomId);
  const data = useRoom((s) => s.data);
  const status = useRoom((s) => s.status);
  const error = useRoom((s) => s.error);
  if (data?.kicked) return <ErrorState code="kicked" params={{ inPlay: true }} />;
  if (status === 'gone') return <ErrorState code={error ?? 'unknown'} params={{ inPlay: true }} />;
  if (!data || data.snapshot.room.id !== roomId)
    return <StateScreen title={t('common.connecting')} />;
  if (data.snapshot.room.state === 'LOBBY') {
    return (
      <Screen>
        <Text variant="h2">{t('room.lobbyPlaceholder')}</Text>
        <ChatPanel snapshot={data.snapshot} />
      </Screen>
    );
  }
  return <RoundScreen data={data} reconnecting={status === 'reconnecting'} />;
}
