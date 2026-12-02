import { LICENCE_ENTRIES, type LicenceEntry, type LicenceKind } from '@bokstavsjakt/content';
import { useMemo } from 'react';
import { Pressable, SectionList, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { SectionHeader } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { useT } from '@/i18n';
import { openExternal } from '@/lib/openExternal';
import { useTheme } from '@/theme/useTheme';

/** Display order of the groups (docs/design/17-settings.md: fonts, dictionaries, sounds, …). */
const KIND_ORDER: readonly LicenceKind[] = [
  'font',
  'dictionary',
  'sound',
  'avatar',
  'content',
  'software',
];

export interface LicensesScreenProps {
  onBack: () => void;
  /** Injected in tests; defaults to the generated licence data (same source as docs/LICENSES.md). */
  entries?: readonly LicenceEntry[];
}

interface Section {
  kind: LicenceKind;
  data: LicenceEntry[];
}

export function groupLicences(entries: readonly LicenceEntry[]): Section[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    data: entries.filter((e) => e.kind === kind).sort((a, b) => a.title.localeCompare(b.title)),
  })).filter((s) => s.data.length > 0);
}

function LicenceItem({ entry }: { entry: LicenceEntry }) {
  const t = useT();
  const { spacing, colors } = useTheme();
  const { url } = entry;
  return (
    <View
      style={{
        paddingVertical: spacing.md,
        gap: spacing.xs,
        borderBottomWidth: 1,
        borderBottomColor: colors.outline,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="bodyBold" style={{ flex: 1 }}>
          {entry.title}
        </Text>
        {entry.status === 'planned' ? <Badge label={t('about.planned')} /> : null}
      </View>
      <Text variant="caption" color="textMuted">
        {t('about.licenseLine', { licence: entry.licence })}
      </Text>
      <Text variant="caption" color="textMuted">
        {t('about.sourceLine', { source: entry.source })}
      </Text>
      {entry.obligations ? (
        <Text variant="caption" color="textMuted">
          {entry.obligations}
        </Text>
      ) : null}
      {url ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('about.opensInBrowser', { label: entry.title })}
          onPress={() => void openExternal(url)}
          style={{ minHeight: 48, justifyContent: 'center' }}
        >
          <Text variant="caption" color="link" style={{ textDecorationLine: 'underline' }}>
            {url}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Licences and attributions (LEG-5), rendered from `LICENCE_ENTRIES` in @bokstavsjakt/content. */
export function LicensesScreen({ onBack, entries = LICENCE_ENTRIES }: LicensesScreenProps) {
  const t = useT();
  const sections = useMemo(() => groupLicences(entries), [entries]);
  return (
    <Screen
      scroll={false}
      header={<TopBar title={t('about.licenses')} onBack={onBack} backLabel={t('common.back')} />}
    >
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={<Text color="textMuted">{t('about.licensesIntro')}</Text>}
        renderSectionHeader={({ section }) => (
          <SectionHeader title={t(`about.licenseKind.${section.kind}`)} />
        )}
        renderItem={({ item }) => <LicenceItem entry={item} />}
        stickySectionHeadersEnabled={false}
      />
    </Screen>
  );
}
