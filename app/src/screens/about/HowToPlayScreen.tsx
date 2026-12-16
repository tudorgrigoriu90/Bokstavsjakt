import { View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { useT, type TKey } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

const TERMS = ['round', 'category', 'stop', 'review', 'streak', 'host', 'code'] as const;

/** Each way to play: its name as Home shows it, and one line on what it is. */
const WAYS: readonly { name: TKey; line: TKey }[] = [
  { name: 'home.solo.title', line: 'howTo.solo' },
  { name: 'home.daily.title', line: 'howTo.daily' },
  { name: 'home.createRoom', line: 'howTo.room' },
  { name: 'pass.entry', line: 'howTo.pass' },
];

export interface HowToPlayScreenProps {
  onBack: () => void;
}

/**
 * "How to play" inside the app (BJ-484): the rules, the points, the ways to play and the words the
 * game uses (round, STOP, streak…). First-time feedback found the settings full of unexplained
 * terms, and the old entry only replayed the intro.
 */
export function HowToPlayScreen({ onBack }: HowToPlayScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const terms = [
    ...TERMS.map((k) => ({
      key: k,
      term: t(`howTo.terms.${k}.term`),
      def: t(`howTo.terms.${k}.def`),
    })),
    {
      key: 'layout',
      term: `${t('settings.answerLayoutList')} / ${t('settings.answerLayoutCards')}`,
      def: t('howTo.terms.layout.def'),
    },
  ];
  return (
    <Screen
      header={<TopBar title={t('howTo.title')} onBack={onBack} backLabel={t('common.back')} />}
    >
      <View style={{ gap: spacing.lg, paddingBottom: spacing.lg }}>
        <Section title={t('howTo.goalTitle')}>
          <Text>{t('howTo.goal')}</Text>
        </Section>
        <Section title={t('howTo.pointsTitle')}>
          <Text>{t('howTo.points')}</Text>
        </Section>
        <Section title={t('howTo.waysTitle')}>
          {WAYS.map((w) => (
            <Text key={w.line}>
              <Text variant="bodyBold">{`${t(w.name)}: ` /* i18n-ignore: label separator */}</Text>
              {t(w.line)}
            </Text>
          ))}
        </Section>
        <Section title={t('howTo.glossaryTitle')}>
          {terms.map((x) => (
            <View key={x.key} testID={`term-${x.key}`} accessible style={{ gap: 2 }}>
              <Text variant="bodyBold">{x.term}</Text>
              <Text color="textMuted">{x.def}</Text>
            </View>
          ))}
        </Section>
      </View>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="h3" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}
