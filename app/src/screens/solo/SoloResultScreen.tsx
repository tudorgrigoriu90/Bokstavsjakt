import { View } from 'react-native';

import type { ContentLang } from '@bokstavsjakt/content';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { ExampleWords } from '@/components/ExampleWords';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { labelText, useLanguage, useT } from '@/i18n';
import type { SoloRow } from '@/solo/solo';
import { useTheme } from '@/theme/useTheme';

export interface SoloResultScreenProps {
  letter: string;
  rows: readonly SoloRow[];
  total: number;
  best: number;
  newBest: boolean;
  /** The game country: example words for missed categories come from its lists (BJ-485). */
  lang: ContentLang;
  onAgain: () => void;
  onDone: () => void;
}

/** Solo result: per-category dictionary verdict, total and best (docs/design/14-solo-practice.md). */
export function SoloResultScreen({
  letter,
  rows,
  total,
  best,
  newBest,
  lang,
  onAgain,
  onDone,
}: SoloResultScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { colors, spacing } = useTheme();
  return (
    <Screen
      header={<TopBar title={t('solo.resultTitle')} onBack={onDone} backLabel={t('a11y.back')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            variant="secondary"
            label={t('solo.again')}
            onPress={onAgain}
            style={{ flex: 1 }}
          />
          <Button label={t('common.done')} onPress={onDone} style={{ flex: 1 }} />
        </View>
      }
    >
      <Text variant="h2" center>
        {t('solo.summary', { letter, points: total, best })}
      </Text>
      {newBest ? (
        <Text variant="h3" center accessibilityLiveRegion="polite">
          {t('solo.newBest')}
        </Text>
      ) : null}
      {rows.map((row) => {
        const category = labelText(row.category.name, language);
        const answer = row.answer || t('solo.emptyAnswer');
        return (
          <View
            key={row.category.id}
            style={{ borderBottomWidth: 1, borderBottomColor: colors.outline }}
          >
            <View
              accessible
              accessibilityLabel={
                row.known
                  ? t('solo.rowKnownA11y', { category, answer, points: row.points })
                  : t('solo.rowUnknownA11y', { category, answer })
              }
              style={{
                minHeight: 56,
                flexDirection: 'row',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: spacing.sm,
                paddingVertical: spacing.xs,
              }}
            >
              <Text variant="label" color="textMuted" style={{ minWidth: 72 }}>
                {category}
              </Text>
              <Text variant="bodyBold" style={{ flex: 1 }}>
                {answer}
              </Text>
              {row.known ? (
                <Badge variant="known" label={t('solo.known')} />
              ) : (
                <Text variant="caption" color="textMuted">
                  {'– ' /* i18n-ignore: neutral dash, never red (§14 states) */}
                  {t('solo.notInList')}
                </Text>
              )}
              <Text variant="bodyBold">{t('solo.points', { points: row.points })}</Text>
            </View>
            {/* Outside the row's single a11y element, so each link can be reached (BJ-485). */}
            {row.known ? null : (
              <ExampleWords dict={row.category.dict} letter={letter} lang={lang} />
            )}
          </View>
        );
      })}
      <Text variant="caption" color="textMuted">
        {t('solo.tip')}
      </Text>
    </Screen>
  );
}
