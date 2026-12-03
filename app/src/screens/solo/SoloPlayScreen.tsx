import { startsWithLetter } from '@bokstavsjakt/game-core';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { LetterTile } from '@/components/LetterTile';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { TopBar } from '@/components/TopBar';
import { useLanguage, useT } from '@/i18n';
import { haptic } from '@/lib/feedback';
import type { SoloCategory } from '@/solo/solo';
import { useTheme } from '@/theme/useTheme';

export interface SoloPlayScreenProps {
  letter: string;
  categories: readonly SoloCategory[];
  seconds: number;
  onFinish: (answers: string[]) => void;
  onQuit: () => void;
  /** Injectable clock for tests. */
  now?: () => number;
}

const LOW_SECONDS = 10;

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Solo answering (the 08 layout with "Klar" instead of STOPP). Fully offline: the timer is local
 * and scoring happens on the device afterwards.
 */
export function SoloPlayScreen({
  letter,
  categories,
  seconds,
  onFinish,
  onQuit,
  now = Date.now,
}: SoloPlayScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const [answers, setAnswers] = useState<string[]>(() => categories.map(() => ''));
  const [deadline] = useState(() => now() + seconds * 1000);
  const [left, setLeft] = useState(seconds);
  const answersRef = useRef(answers);
  const finished = useRef(false);
  const warned = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onFinish(answersRef.current);
  };
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - now()) / 1000));
      setLeft(remaining);
      if (remaining <= LOW_SECONDS && !warned.current) {
        warned.current = true;
        void haptic('warning');
      }
      if (remaining === 0) finishRef.current();
    }, 250);
    return () => clearInterval(id);
  }, [deadline, now]);

  const setAnswer = (i: number, value: string) => {
    setAnswers((prev) => {
      const next = prev.map((a, j) => (j === i ? value : a));
      answersRef.current = next;
      return next;
    });
  };

  const filled = answers.filter((a) => a.trim() !== '').length;
  const low = left <= LOW_SECONDS;
  const fraction = seconds > 0 ? left / seconds : 0;

  return (
    <Screen
      header={
        <TopBar
          title={t('solo.title')}
          onBack={onQuit}
          backLabel={t('a11y.back')}
          right={
            <Text
              variant="h2"
              color="onSecondary"
              accessibilityLabel={t('solo.timeLeftA11y', { seconds: left })}
            >
              {formatClock(left)}
            </Text>
          }
        />
      }
      footer={
        <>
          <Text color="textMuted" center>
            {t('solo.filled', { count: filled, total: categories.length })}
          </Text>
          <Button label={t('solo.finish')} onPress={finish} />
        </>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <LetterTile letter={letter} accessibilityLabel={t('a11y.letterTile', { letter })} />
        <View
          testID="solo-timer"
          importantForAccessibility="no-hide-descendants"
          style={{
            flex: 1,
            height: 12,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: colors.outline,
            backgroundColor: colors.surfaceAlt,
            overflow: 'hidden',
          }}
        >
          <View
            testID="solo-timer-fill"
            style={{
              width: `${Math.round(fraction * 100)}%`,
              height: '100%',
              backgroundColor: low ? colors.timerLow : colors.accent,
            }}
          />
        </View>
      </View>
      {categories.map((category, i) => {
        const value = answers[i] ?? '';
        const wrong = value.trim() !== '' && !startsWithLetter(value, letter, 'sv');
        return (
          <TextField
            key={category.id}
            label={category.name[language]}
            accessibilityLabel={t('solo.fieldA11y', {
              category: category.name[language],
              index: i + 1,
              total: categories.length,
            })}
            value={value}
            onChangeText={(v) => setAnswer(i, v)}
            maxLength={40}
            error={wrong ? t('solo.wrongLetter', { letter }) : null}
            returnKeyType={i === categories.length - 1 ? 'done' : 'next'}
          />
        );
      })}
    </Screen>
  );
}
