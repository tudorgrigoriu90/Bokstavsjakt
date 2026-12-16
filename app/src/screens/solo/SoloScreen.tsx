import type { RandomInt } from '@bokstavsjakt/game-core';
import { useState } from 'react';

import { useT } from '@/i18n';
import { makeBots, playAgainstBots, type BotGame } from '@/solo/bots';
import { resolveSoloCategories, scoreSolo, type SoloCategory, type SoloRow } from '@/solo/solo';
import { useGameLanguage } from '@/stores/settings';
import { useProgress } from '@/stores/progress';
import { useSolo } from '@/stores/solo';

import { LocalGameResultScreen } from './LocalGameResultScreen';
import { SoloPlayScreen } from './SoloPlayScreen';
import { SoloResultScreen } from './SoloResultScreen';
import { SoloSetupScreen } from './SoloSetupScreen';

type Phase =
  | { name: 'setup' }
  | { name: 'play'; letter: string; categories: SoloCategory[]; seconds: number; round: number }
  | { name: 'result'; letter: string; rows: SoloRow[]; total: number; newBest: boolean }
  | { name: 'botResult'; game: BotGame };

export interface SoloScreenProps {
  onExit: () => void;
  /** Opens pass-and-play (BJ-219). */
  onPassAndPlay?: () => void;
  now?: () => number;
  /** Random source for the bots' answers (tests pass a fixed one). */
  rng?: RandomInt;
}

/** Öva själv flow: setup → play → result, all on the device (FR-074, works offline). */
export function SoloScreen({ onExit, onPassAndPlay, now, rng }: SoloScreenProps) {
  const lang = useGameLanguage();
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ name: 'setup' });
  const [round, setRound] = useState(0);

  if (phase.name === 'play') {
    return (
      <SoloPlayScreen
        key={phase.round}
        letter={phase.letter}
        categories={phase.categories}
        seconds={phase.seconds}
        now={now}
        onQuit={() => setPhase({ name: 'setup' })}
        onFinish={(answers) => {
          useProgress.getState().finishGame();
          const { botCount, botLevel } = useSolo.getState();
          if (botCount > 0) {
            // Against bots the round is a game, not practice: the personal best is untouched (OQ-74).
            const game = playAgainstBots({
              letter: phase.letter,
              categories: phase.categories,
              answers,
              bots: makeBots(botCount, botLevel),
              lang,
              rng,
            });
            setPhase({ name: 'botResult', game });
            return;
          }
          const { rows, total } = scoreSolo(phase.letter, phase.categories, answers, lang);
          const newBest = useSolo.getState().recordScore(total);
          setPhase({ name: 'result', letter: phase.letter, rows, total, newBest });
        }}
      />
    );
  }
  if (phase.name === 'botResult') {
    return (
      <LocalGameResultScreen
        lang={lang}
        game={phase.game}
        summary={t('solo.placeSummary', {
          rank: phase.game.me.rank,
          count: phase.game.players.length,
          points: phase.game.me.total,
        })}
        onAgain={() => setPhase({ name: 'setup' })}
        onDone={onExit}
      />
    );
  }
  if (phase.name === 'result') {
    return (
      <SoloResultScreen
        lang={lang}
        letter={phase.letter}
        rows={phase.rows}
        total={phase.total}
        best={useSolo.getState().best}
        newBest={phase.newBest}
        onAgain={() => setPhase({ name: 'setup' })}
        onDone={onExit}
      />
    );
  }
  return (
    <SoloSetupScreen
      onBack={onExit}
      onPassAndPlay={onPassAndPlay}
      onStart={(letter) => {
        const { categoryIds, seconds } = useSolo.getState();
        setRound(round + 1);
        setPhase({
          name: 'play',
          letter,
          categories: resolveSoloCategories(categoryIds, lang),
          seconds,
          round: round + 1,
        });
      }}
    />
  );
}
