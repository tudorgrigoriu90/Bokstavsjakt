import type { RandomInt } from '@bokstavsjakt/game-core';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Stepper } from '@/components/Stepper';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { TopBar } from '@/components/TopBar';
import { labelText, useLanguage, useT } from '@/i18n';
import { LimitNote } from '@/pro/LimitNote';
import { scoreLocalGame, type LocalGame } from '@/solo/localGame';
import {
  randomSoloLetter,
  resolveSoloCategories,
  SOLO_TIMES,
  type SoloCategory,
} from '@/solo/solo';
import { useEntitlements } from '@/stores/entitlements';
import { useProgress } from '@/stores/progress';
import { useGameLanguage } from '@/stores/settings';
import { useSolo } from '@/stores/solo';
import { useTheme } from '@/theme/useTheme';

import { LocalGameResultScreen } from './LocalGameResultScreen';
import { SoloPlayScreen } from './SoloPlayScreen';

export const PASS_MIN_PLAYERS = 2;
export const PASS_MAX_PLAYERS = 8;
/** Free players share one phone with one friend; 3–8 is Pro (owner decision 2026-12-13, BJ-468). */
export const PASS_FREE_MAX_PLAYERS = 2;
const NAME_MAX = 16;

interface Turn {
  letter: string;
  categories: SoloCategory[];
  seconds: number;
  names: string[];
  /** Answers of the players who have played, in turn order. */
  sheets: string[][];
}

type Phase =
  | { name: 'setup' }
  | { name: 'handover'; turn: Turn }
  | { name: 'play'; turn: Turn }
  | { name: 'result'; game: LocalGame };

export interface PassPlayScreenProps {
  onExit: () => void;
  now?: () => number;
  /** Random source for the letter (tests pass a fixed one). */
  rng?: RandomInt;
}

/**
 * Pass-and-play (BJ-219, FR-077): 2 players free, 3–8 with Pro (BJ-468), take turns on one device with the same letter,
 * categories and time. A hand-over screen sits between turns so nobody sees earlier answers.
 * Scoring is the on-device game-core scoring; nothing is sent to the server.
 */
export function PassPlayScreen({ onExit, now, rng }: PassPlayScreenProps) {
  const t = useT();
  const lang = useGameLanguage();
  const [phase, setPhase] = useState<Phase>({ name: 'setup' });
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: PASS_MIN_PLAYERS }, () => ''),
  );

  if (phase.name === 'handover') {
    const { turn } = phase;
    const index = turn.sheets.length;
    const name = turn.names[index] ?? '';
    return (
      <Screen
        header={
          <TopBar
            title={t('pass.turnOf', { name, index: index + 1, count: turn.names.length })}
            onBack={() => setPhase({ name: 'setup' })}
            backLabel={t('a11y.back')}
          />
        }
        footer={
          <Button
            label={t('pass.handoverStart', { name })}
            onPress={() => setPhase({ name: 'play', turn })}
          />
        }
      >
        <Text variant="h1" center accessibilityRole="header">
          {t('pass.handoverTitle', { name })}
        </Text>
        <Text center color="textMuted">
          {t('pass.handoverBody')}
        </Text>
      </Screen>
    );
  }

  if (phase.name === 'play') {
    const { turn } = phase;
    const index = turn.sheets.length;
    const name = turn.names[index] ?? '';
    return (
      <SoloPlayScreen
        key={index}
        title={t('pass.turnOf', { name, index: index + 1, count: turn.names.length })}
        letter={turn.letter}
        categories={turn.categories}
        seconds={turn.seconds}
        now={now}
        onQuit={() => setPhase({ name: 'setup' })}
        onFinish={(answers) => {
          const next = { ...turn, sheets: [...turn.sheets, answers] };
          if (next.sheets.length < turn.names.length) {
            setPhase({ name: 'handover', turn: next });
            return;
          }
          const game = scoreLocalGame({
            letter: turn.letter,
            categories: turn.categories,
            lang,
            sheets: next.sheets.map((sheet, i) => ({
              id: `p${i + 1}`,
              name: turn.names[i] ?? '',
              answers: sheet,
            })),
          });
          useProgress.getState().finishGame();
          setPhase({ name: 'result', game });
        }}
      />
    );
  }

  if (phase.name === 'result') {
    const winners = phase.game.players.filter((p) => p.rank === 1).map((p) => p.name ?? '');
    return (
      <LocalGameResultScreen
        lang={lang}
        game={phase.game}
        summary={
          winners.length === 1
            ? t('pass.winner', { name: winners[0] ?? '' })
            : t('pass.tie', { names: winners.join(', ') })
        }
        onAgain={() => setPhase({ name: 'setup' })}
        onDone={onExit}
      />
    );
  }

  return (
    <PassSetup
      names={names}
      onNames={setNames}
      onBack={onExit}
      onStart={(finalNames) => {
        const { categoryIds, seconds } = useSolo.getState();
        setPhase({
          name: 'handover',
          turn: {
            letter: randomSoloLetter(rng, lang),
            categories: resolveSoloCategories(categoryIds, lang),
            seconds,
            names: finalNames,
            sheets: [],
          },
        });
      }}
    />
  );
}

function PassSetup({
  names,
  onNames,
  onBack,
  onStart,
}: {
  names: string[];
  onNames: (names: string[]) => void;
  onBack: () => void;
  onStart: (names: string[]) => void;
}) {
  const t = useT();
  const language = useLanguage();
  const lang = useGameLanguage();
  const { spacing } = useTheme();
  const { categoryIds, seconds, setSeconds } = useSolo();
  const categories = resolveSoloCategories(categoryIds, lang);
  const pro = useEntitlements((s) => s.pro);
  const maxPlayers = pro ? PASS_MAX_PLAYERS : PASS_FREE_MAX_PLAYERS;
  // Names kept from a Pro game are cut to the free size if Pro is gone.
  const shown = names.slice(0, maxPlayers);
  const finalNames = shown.map((n, i) => n.trim() || t('pass.defaultName', { index: i + 1 }));
  return (
    <Screen
      header={<TopBar title={t('pass.title')} onBack={onBack} backLabel={t('a11y.back')} />}
      footer={<Button label={t('solo.start')} onPress={() => onStart(finalNames)} />}
    >
      <Text color="textMuted">{t('pass.intro')}</Text>
      <Stepper
        label={t('pass.players')}
        value={shown.length}
        min={PASS_MIN_PLAYERS}
        max={maxPlayers}
        testID="pass-players"
        onChange={(count) => onNames(Array.from({ length: count }, (_, i) => names[i] ?? ''))}
      />
      {!pro && shown.length >= PASS_FREE_MAX_PLAYERS ? (
        <LimitNote
          limit="pass_players"
          where={{ screen: 'passPlay' }}
          max={PASS_FREE_MAX_PLAYERS}
        />
      ) : null}
      <View style={{ gap: spacing.sm }}>
        {shown.map((name, i) => (
          <TextField
            key={i}
            label={t('pass.playerLabel', { index: i + 1 })}
            placeholder={t('pass.defaultName', { index: i + 1 })}
            value={name}
            maxLength={NAME_MAX}
            autoCapitalize="words"
            onChangeText={(text) => onNames(shown.map((n, j) => (j === i ? text : n)))}
          />
        ))}
      </View>
      <SegmentedControl<string>
        label={t('solo.time')}
        value={String(seconds)}
        onChange={(v) => setSeconds(Number(v))}
        options={SOLO_TIMES.map((s) => ({
          value: String(s),
          label: t('solo.seconds', { count: s }),
        }))}
      />
      <Text variant="bodyBold">{t('solo.categories', { count: categories.length })}</Text>
      <Text color="textMuted">
        {categories.map((c) => labelText(c.name, language)).join(' · ')}
      </Text>
      <Text variant="caption" color="textMuted">
        {t('pass.categoriesHint')}
      </Text>
    </Screen>
  );
}
