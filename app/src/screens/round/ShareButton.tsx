import { buildShareText } from '@bokstavsjakt/game-core';
import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useState } from 'react';
import { Share } from 'react-native';

import { Button } from '@/components/Button';
import { showToast } from '@/components/Toast';
import { DEFAULT_GAME_LANGUAGE, roomCountry, type GameLanguage } from '@/countries';
import { useT } from '@/i18n';
import { useGameHistory } from '@/stores/gameHistory';

import { latestResult, type RoundResult } from './results';

/**
 * Spoiler-free share text for a finished game (FR-075): date, the round letters, my total and
 * one square per category answer I gave, built by game-core `buildShareText` from numbers only,
 * so answers and nicknames cannot leak.
 */
export function gameShareText(
  rounds: readonly RoundResult[],
  final: RoundResult | null,
  meId: string,
  endedAt: Date,
  /** The room's language: the date is written in it ("1 dec" / "1 dec."). */
  lang: GameLanguage = DEFAULT_GAME_LANGUAGE,
): string {
  const all =
    final && !rounds.some((r) => r.roundNumber === final.roundNumber)
      ? [...rounds, final]
      : rounds.length > 0
        ? rounds
        : final
          ? [final]
          : [];
  const letters = all.map((r) => r.letter).join(' ');
  const points = all.flatMap((r) =>
    r.categories.map((c) => c.answers.find((a) => a.userId === meId)?.points ?? 0),
  );
  const total = final?.players.find((p) => p.userId === meId)?.total;
  return buildShareText({ date: endedAt, letter: letters, points, total }, lang);
}

export interface ShareButtonProps {
  snapshot: RoomSnapshot;
  /** Injectable clock for tests. */
  now?: () => Date;
}

/**
 * "Dela" on the podium: opens the system share sheet with the text card. The image variant of
 * docs/design/12 needs a view-capture dependency and is not built (text only, BJ-217 note).
 */
export function ShareButton({ snapshot, now = () => new Date() }: ShareButtonProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    const history = useGameHistory.getState();
    const rounds = history.roomId === snapshot.room.id ? history.rounds : [];
    const message = gameShareText(
      rounds,
      latestResult(snapshot),
      snapshot.me.userId,
      now(),
      roomCountry(snapshot.room.settings.language),
    );
    setBusy(true);
    try {
      await Share.share({ message });
    } catch {
      showToast(t('error.unknown'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      variant="secondary"
      label={t('gameOver.share')}
      onPress={() => void share()}
      loading={busy}
    />
  );
}
