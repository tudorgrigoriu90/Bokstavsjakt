import { labelText, useLanguage, useT } from '@/i18n';
import type { SoloCategory } from '@/solo/solo';

import { useGameLanguage } from '@/stores/settings';

import { TimedAnswerScreen } from '../play/TimedAnswerScreen';

export interface SoloPlayScreenProps {
  letter: string;
  categories: readonly SoloCategory[];
  seconds: number;
  onFinish: (answers: string[]) => void;
  onQuit: () => void;
  /** Top bar title (pass-and-play shows whose turn it is). */
  title?: string;
  /** Injectable clock for tests. */
  now?: () => number;
}

/**
 * Solo answering (the 08 layout with "Klar" instead of STOPP). Fully offline: the timer is local
 * and scoring happens on the device afterwards.
 */
export function SoloPlayScreen({ categories, title, ...rest }: SoloPlayScreenProps) {
  const lang = useGameLanguage();
  const t = useT();
  const language = useLanguage();
  return (
    <TimedAnswerScreen
      {...rest}
      title={title ?? t('solo.title')}
      finishLabel={t('solo.finish')}
      lang={lang}
      fields={categories.map((c) => ({ key: c.id, label: labelText(c.name, language) }))}
      timerTestID="solo-timer"
    />
  );
}
