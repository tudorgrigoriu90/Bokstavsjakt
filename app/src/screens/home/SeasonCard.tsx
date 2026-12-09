import { activeSeasonalSets, type SeasonalSet } from '@bokstavsjakt/content';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Card } from '../../components/Card';
import { Ornament, type OrnamentKind } from '../../components/Ornament';
import { Text } from '../../components/Text';
import { labelText, useLanguage, useT } from '../../i18n';
import { useConnectivity } from '../../stores/connectivity';
import { useGameLanguage } from '../../stores/settings';
import { useTheme } from '../../theme/useTheme';

/** Folk motif per set; Melodifestivalen has none (BJ-206 AC4, PRD §9.2). */
const MOTIFS: Readonly<Record<string, OrnamentKind>> = {
  sasong_midsommar: 'wreath',
  sasong_jul: 'straw-star',
  sezon_craciun: 'straw-star',
};

/** The seasonal skin of a set: its ornament, or null for a neutral (no folk ornament) set. */
export function seasonOrnament(set: SeasonalSet): OrnamentKind | null {
  if (!set.folkOrnaments) return null;
  return MOTIFS[set.id] ?? 'flower';
}

export interface SeasonCardProps {
  /** The instant judged against the game country's windows (tests pass a fixed one). */
  now?: Date;
}

/**
 * Home card for the game country's seasonal sets in season (FR-064, BJ-206, OQ-70): free for everyone until the window
 * ends, with the set's seasonal skin. Nothing outside every window; Pro hosts find all sets in the
 * category picker all year (FR-121). No purchase prompt.
 */
export function SeasonCard({ now = new Date() }: SeasonCardProps) {
  const t = useT();
  const language = useLanguage();
  const { spacing } = useTheme();
  const online = useConnectivity((s) => s.online);
  const sets = activeSeasonalSets(useGameLanguage(), now);
  if (sets.length === 0) return null;
  return (
    <View testID="season-card" style={{ gap: spacing.md }}>
      {sets.map((set) => {
        const title = t('home.season.title', { name: labelText(set.name, language) });
        const body = t('home.season.body', {
          count: set.categories.length,
          to: `${set.window.to.day}/${set.window.to.month}`,
        });
        const ornament = seasonOrnament(set);
        return (
          <Card
            key={set.id}
            onPress={online ? () => router.push('/room/create') : undefined}
            accessibilityLabel={`${title}. ${body}`}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              {ornament ? <Ornament kind={ornament} size={48} /> : null}
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Text variant="h3">{title}</Text>
                <Text color="textMuted">{body}</Text>
              </View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}
