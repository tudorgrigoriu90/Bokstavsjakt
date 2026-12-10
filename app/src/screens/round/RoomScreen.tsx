import { useEffect } from 'react';

import { StateScreen } from '@/components/StateScreen';
import { useT } from '@/i18n';
import { ErrorState } from '@/screens/errors/ErrorState';
import { useRecentRooms } from '@/stores/recentRooms';
import { useRoom, useRoomConnection } from '@/stores/room';

import { LobbyScreen } from '@/screens/lobby/LobbyScreen';

import { GameMenuProvider } from './GameMenu';
import { RoundScreen } from './RoundScreen';

export interface RoomScreenProps {
  roomId: string | null;
}

/**
 * Minimal room router (`/room/[id]`): connects once, shows the error state when the room is gone,
 * the lobby (APP-C, BJ-158) while in LOBBY and `RoundScreen` (APP-D) for every other
 * state. A room that closes while I am in it shows "Rummet är stängt" and leaves the recent rooms
 * (BJ-373), instead of the endless "Ansluter…" of APP-5.
 */
export function RoomScreen({ roomId }: RoomScreenProps) {
  const t = useT();
  useRoomConnection(roomId);
  const data = useRoom((s) => s.data);
  const status = useRoom((s) => s.status);
  const error = useRoom((s) => s.error);
  const closedCode = data?.snapshot.room.state === 'CLOSED' ? data.snapshot.room.code : null;
  useEffect(() => {
    if (closedCode) useRecentRooms.getState().forget(closedCode);
  }, [closedCode]);
  if (data?.kicked) return <ErrorState code="kicked" params={{ inPlay: true }} />;
  if (status === 'gone') return <ErrorState code={error ?? 'unknown'} params={{ inPlay: true }} />;
  if (!data || data.snapshot.room.id !== roomId)
    return <StateScreen title={t('common.connecting')} />;
  if (closedCode) return <ErrorState code="room_closed" params={{ inPlay: true }} />;
  if (data.snapshot.room.state === 'LOBBY')
    return <LobbyScreen data={data} reconnecting={status === 'reconnecting'} />;
  return (
    <GameMenuProvider roomId={data.snapshot.room.id}>
      <RoundScreen data={data} reconnecting={status === 'reconnecting'} />
    </GameMenuProvider>
  );
}
