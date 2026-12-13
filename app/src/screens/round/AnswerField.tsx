import {
  MAX_ANSWER_LENGTH,
  startsWithLetter,
  typedInOtherScript,
  type RoomLanguage,
} from '@bokstavsjakt/game-core';
import { memo, type ComponentRef, type Ref } from 'react';
import type { TextInput } from 'react-native';

import { TextField } from '@/components/TextField';
import { useT } from '@/i18n';
import { useAnswers } from '@/stores/answers';
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

/** The counter appears from this many characters (docs/design/08). */
export const COUNTER_FROM = 35;

export interface AnswerFieldProps {
  index: number;
  total: number;
  category: string;
  letter: string;
  /** The room's language: Romanian accepts a letter without its diacritics (OQ-69). */
  lang?: RoomLanguage;
  editable: boolean;
  inputRef: Ref<ComponentRef<typeof TextInput>>;
  onNext: (index: number) => void;
  /** Tells the screen which field has the focus ("Nästa fält", BJ-451). */
  onFocusField?: (index: number) => void;
  /**
   * The cards layout (BJ-463): the category is shown above the card, so the field's visible label
   * names the letter; the keyboard stays open on "Nästa" and the field takes the focus at once.
   */
  card?: boolean;
}

/**
 * One answer input. Subscribes to its own answer only, so typing re-renders this field and not
 * the other 14 (NFR-PERF-3). The value is stored exactly as typed: no trimming, case changes or
 * autocorrect, so IME composition and å/ä/ö are never interrupted (NFR-COMP-3). A wrong first
 * letter is a soft warning only (FR-031); the server decides. An answer typed in another alphabet
 * (a Latin keyboard in a Greek room, where Latin A and Greek Α look alike) asks for the other
 * keyboard instead (BJ-434, OQ-230).
 */
export const AnswerField = memo(function AnswerField({
  index,
  total,
  category,
  letter,
  lang = DEFAULT_GAME_LANGUAGE,
  editable,
  inputRef,
  onNext,
  onFocusField,
  card = false,
}: AnswerFieldProps) {
  const t = useT();
  const value = useAnswers((s) => s.answers[index] ?? '');
  const setAnswer = useAnswers((s) => s.setAnswer);
  const wrong = value.trim() !== '' && !startsWithLetter(value, letter, lang);
  const last = index === total - 1 && !card;
  return (
    <TextField
      ref={inputRef}
      testID={`answer-${index}`}
      label={card ? t('answering.deck.startsWith', { letter }) : category}
      autoFocus={card}
      large={card}
      accessibilityLabel={t('a11y.answering.field', { category, index: index + 1, total })}
      value={value}
      onChangeText={(v) => setAnswer(index, v)}
      maxLength={MAX_ANSWER_LENGTH}
      showCounter={value.length >= COUNTER_FROM}
      error={
        wrong && typedInOtherScript(value, lang)
          ? t('answering.otherScript', { letter })
          : wrong
            ? t('answering.wrongLetter', { letter })
            : null
      }
      editable={editable}
      autoCorrect={false}
      spellCheck={false}
      autoComplete="off"
      autoCapitalize="sentences"
      keyboardType="default"
      returnKeyType={last ? 'done' : 'next'}
      returnKeyLabel={last ? undefined : t('answering.next')}
      submitBehavior={last ? 'blurAndSubmit' : 'submit'}
      onSubmitEditing={() => onNext(index)}
      onFocus={() => onFocusField?.(index)}
    />
  );
});
