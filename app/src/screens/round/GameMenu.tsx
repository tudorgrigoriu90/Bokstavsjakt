import { router } from 'expo-router';
import { createContext, useCallback, useEffect, useState, type ReactNode } from 'react';
import { BackHandler } from 'react-native';

import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { useT } from '@/i18n';
import { filledCount, useAnswers } from '@/stores/answers';
import { useRoom } from '@/stores/room';

/** Opens the in-game menu; null outside a game (GameHeader then shows no menu button). */
export const GameMenuContext = createContext<(() => void) | null>(null);

/** How long leaving waits for the last answers before it goes anyway. */
const FLUSH_MS = 3000;

/** Sends written answers that are not on the server yet (leaving must not lose them). */
function flushAnswers(): Promise<unknown> {
  const a = useAnswers.getState();
  if (!a.roundId || a.status !== 'idle' || filledCount(a.answers) === 0) return Promise.resolve();
  return Promise.race([a.submit(), new Promise((r) => setTimeout(r, FLUSH_MS))]);
}

type Open = null | 'menu' | 'leave' | 'rules';

/**
 * BJ-377 (audit APP-2, APP-9, E1): leaving a game is a choice, never a trap or a silent exit. The
 * menu offers Leave and Rules (reporting a player stays in the round results, BJ-231); Android
 * back asks before leaving; leaving flushes the answers and tells the server (`leave_room`), and so
 * does the room route going away.
 */
export function GameMenuProvider({ roomId, children }: { roomId: string; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState<Open>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen('leave');
      return true;
    });
    return () => sub.remove();
  }, []);
  useEffect(() => () => void flushAnswers(), []);

  const leave = useCallback(async () => {
    setLeaving(true);
    await flushAnswers();
    try {
      await callRpc('leave_room', { roomId });
    } catch {
      // Leaving works offline too: the server times the seat out after 5 minutes.
    }
    setOpen(null);
    useRoom.getState().leave();
    router.replace('/');
  }, [roomId]);

  const close = () => setOpen(null);
  return (
    <GameMenuContext.Provider value={() => setOpen('menu')}>
      {children}
      <Dialog
        visible={open === 'menu'}
        title={t('game.menuTitle')}
        onDismiss={close}
        dismissLabel={t('common.close')}
        actions={
          <>
            <Button variant="secondary" label={t('game.rules')} onPress={() => setOpen('rules')} />
            <Button variant="secondary" label={t('game.leave')} onPress={() => setOpen('leave')} />
            <Button label={t('common.close')} onPress={close} />
          </>
        }
      />
      <Dialog
        visible={open === 'rules'}
        title={t('game.rules')}
        body={t('game.rulesBody')}
        onDismiss={close}
        dismissLabel={t('common.close')}
        actions={
          <>
            {/* BJ-484: the whole explanation, with the game's words, one tap away. */}
            <Button
              variant="secondary"
              label={t('howTo.more')}
              onPress={() => {
                close();
                router.push('/settings/how-to-play');
              }}
            />
            <Button label={t('common.close')} onPress={close} />
          </>
        }
      />
      <Dialog
        visible={open === 'leave'}
        title={t('game.leaveTitle')}
        body={t('game.leaveBody')}
        onDismiss={close}
        dismissLabel={t('common.cancel')}
        actions={
          <>
            <Button variant="secondary" label={t('common.cancel')} onPress={close} />
            <Button label={t('game.leaveConfirm')} onPress={() => void leave()} loading={leaving} />
          </>
        }
      />
    </GameMenuContext.Provider>
  );
}
