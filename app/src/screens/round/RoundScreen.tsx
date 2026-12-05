import { useEffect } from 'react';
import { View } from 'react-native';

import { StateScreen } from '@/components/StateScreen';
import { useT } from '@/i18n';
import type { RoomData } from '@/realtime/roomReducer';
import { useAnswers } from '@/stores/answers';
import { ChatPanel } from '@/screens/chat/ChatPanel';
import { ReactionBar } from '@/screens/chat/ReactionBar';
import { useGameHistory } from '@/stores/gameHistory';

import { Answering } from './Answering';
import { GameOver } from './GameOver';
import { LetterReveal } from './LetterReveal';
import { latestResult } from './results';
import { RoundResults } from './RoundResults';
import { ShareButton } from './ShareButton';
import { StopOverlay } from './StopOverlay';
import { Validation } from './Validation';
import { useAnswerSubmission } from './useAnswerSubmission';
import { useAutoAdvance } from './useAutoAdvance';

const submitNow = () => void useAnswers.getState().submit();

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
  useAnswerSubmission(snapshot, clockOffsetMs);
  const latest = latestResult(snapshot);
  const roomId = snapshot.room.id;
  useEffect(() => {
    if (latest) useGameHistory.getState().record(roomId, latest);
  }, [latest, roomId]);
  switch (snapshot.room.state) {
    case 'LETTER_REVEAL':
      return <LetterReveal key={snapshot.round?.id} snapshot={snapshot} />;
    case 'ANSWERING':
    case 'COLLECTING':
      return (
        <View style={{ flex: 1 }}>
          <Answering
            key={snapshot.round?.id}
            snapshot={snapshot}
            clockOffsetMs={clockOffsetMs}
            reconnecting={reconnecting}
            onStopped={submitNow}
          />
          {snapshot.room.state === 'COLLECTING' ? (
            <StopOverlay
              key={`stop-${snapshot.round?.id}`}
              snapshot={snapshot}
              clockOffsetMs={clockOffsetMs}
            />
          ) : null}
        </View>
      );
    case 'VALIDATING':
      return (
        <Validation snapshot={snapshot} clockOffsetMs={clockOffsetMs} reconnecting={reconnecting} />
      );
    case 'ROUND_RESULTS':
      return (
        <RoundResults
          snapshot={snapshot}
          clockOffsetMs={clockOffsetMs}
          reconnecting={reconnecting}
          social={
            <>
              <ReactionBar roomId={roomId} />
              <ChatPanel snapshot={snapshot} maxLines={3} />
            </>
          }
        />
      );
    case 'GAME_OVER':
      return (
        <GameOver
          snapshot={snapshot}
          reconnecting={reconnecting}
          share={<ShareButton snapshot={snapshot} />}
        />
      );
    default:
      return <StateScreen title={t('common.loading')} />;
  }
}
