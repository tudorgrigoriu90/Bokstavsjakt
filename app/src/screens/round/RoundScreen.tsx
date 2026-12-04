import { StateScreen } from '@/components/StateScreen';
import { useT } from '@/i18n';
import type { RoomData } from '@/realtime/roomReducer';

import { Answering } from './Answering';
import { LetterReveal } from './LetterReveal';
import { useAutoAdvance } from './useAutoAdvance';

export interface RoundScreenProps {
  data: RoomData;
  /** True while the channel reconnects (shows the "Ansluter…" banner). */
  reconnecting?: boolean;
}

/**
 * Every room state after the lobby (APP-D): picks the screen for `room.state` and requests due
 * transitions at the server deadlines. The room route renders it for every state but LOBBY.
 */
export function RoundScreen({ data, reconnecting = false }: RoundScreenProps) {
  const t = useT();
  const { snapshot, clockOffsetMs } = data;
  useAutoAdvance(snapshot, clockOffsetMs);
  switch (snapshot.room.state) {
    case 'LETTER_REVEAL':
      return <LetterReveal key={snapshot.round?.id} snapshot={snapshot} />;
    case 'ANSWERING':
    case 'COLLECTING':
      return (
        <Answering
          key={snapshot.round?.id}
          snapshot={snapshot}
          clockOffsetMs={clockOffsetMs}
          reconnecting={reconnecting}
        />
      );
    default:
      return <StateScreen title={t('common.loading')} />;
  }
}
