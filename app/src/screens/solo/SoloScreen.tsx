import { useState } from 'react';

import { resolveSoloCategories, scoreSolo, type SoloCategory, type SoloRow } from '@/solo/solo';
import { useGameLanguage } from '@/stores/settings';
import { useSolo } from '@/stores/solo';

import { SoloPlayScreen } from './SoloPlayScreen';
import { SoloResultScreen } from './SoloResultScreen';
import { SoloSetupScreen } from './SoloSetupScreen';

type Phase =
  | { name: 'setup' }
  | { name: 'play'; letter: string; categories: SoloCategory[]; seconds: number; round: number }
  | { name: 'result'; letter: string; rows: SoloRow[]; total: number; newBest: boolean };

export interface SoloScreenProps {
  onExit: () => void;
  now?: () => number;
}

/** Öva själv flow: setup → play → result, all on the device (FR-074, works offline). */
export function SoloScreen({ onExit, now }: SoloScreenProps) {
  const lang = useGameLanguage();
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
          const { rows, total } = scoreSolo(phase.letter, phase.categories, answers, lang);
          const newBest = useSolo.getState().recordScore(total);
          setPhase({ name: 'result', letter: phase.letter, rows, total, newBest });
        }}
      />
    );
  }
  if (phase.name === 'result') {
    return (
      <SoloResultScreen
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
