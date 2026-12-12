import { useEffect } from 'react';

import { StateScreen } from '@/components/StateScreen';
import { toGameLanguage } from '@/countries';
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
  // Only the fields this router renders (BJ-402): a new snapshot re-renders the game screen, not
  // the router and its connection hook.
  const kicked = useRoom((s) => s.data?.kicked === true);
  const shownId = useRoom((s) => s.data?.snapshot.room.id ?? null);
  const state = useRoom((s) => s.data?.snapshot.room.state ?? null);
  const code = useRoom((s) => s.data?.snapshot.room.code ?? null);
  // A room of a country this build does not know (protocol 22) is not guessed at (BJ-425).
  const unknownCountry = useRoom((s) => {
    const language = s.data?.snapshot.room.settings.language;
    return language !== undefined && toGameLanguage(language) === null;
  });
  const status = useRoom((s) => s.status);
  const error = useRoom((s) => s.error);
  const closedCode = state === 'CLOSED' ? code : null;
  useEffect(() => {
    if (closedCode) useRecentRooms.getState().forget(closedCode);
  }, [closedCode]);
  if (kicked) return <ErrorState code="kicked" params={{ inPlay: true }} />;
  if (status === 'gone') return <ErrorState code={error ?? 'unknown'} params={{ inPlay: true }} />;
  if (shownId === null || shownId !== roomId) return <StateScreen title={t('common.connecting')} />;
  if (closedCode) return <ErrorState code="room_closed" params={{ inPlay: true }} />;
  if (unknownCountry) return <ErrorState code="unknown_country" params={{ inPlay: true }} />;
  return <RoomBody reconnecting={status === 'reconnecting'} />;
}

/** The lobby or the game, re-rendered with every snapshot. */
function RoomBody({ reconnecting }: { reconnecting: boolean }) {
  const data = useRoom((s) => s.data);
  if (!data) return null;
  if (data.snapshot.room.state === 'LOBBY')
    return <LobbyScreen data={data} reconnecting={reconnecting} />;
  return (
    <GameMenuProvider roomId={data.snapshot.room.id}>
      <RoundScreen data={data} reconnecting={reconnecting} />
    </GameMenuProvider>
  );
}
