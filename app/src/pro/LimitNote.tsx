import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { track } from '@/analytics';
import { Text } from '@/components/Text';
import { useT, type TKey } from '@/i18n';
import { useEntitlements } from '@/stores/entitlements';
import { useTheme } from '@/theme/useTheme';

import { canShowUpsell, type UpsellWhere } from './upsell';

export type LimitKind = 'players' | 'custom_categories' | 'saved_sets' | 'pack';

export interface LimitNoteProps {
  limit: LimitKind;
  /** Where the note is shown; decides whether the Pro sentence and link may appear. */
  where: UpsellWhere;
  /** The limit that was reached (players, custom categories). */
  max?: number;
  /** "Läs mer"; defaults to the store opened from a limit. */
  onReadMore?: () => void;
}

const COPY: Record<LimitKind, { fact: TKey | null; pitch: TKey }> = {
  players: { fact: 'upsell.roomFullFact', pitch: 'upsell.roomFull' },
  custom_categories: { fact: 'upsell.customCategoriesFact', pitch: 'upsell.customCategories' },
  saved_sets: { fact: null, pitch: 'upsell.savedSets' },
  pack: { fact: null, pitch: 'upsell.pack' },
};

const openStore = () => router.push({ pathname: '/store', params: { from: 'limit' } });

/**
 * A gentle inline note when a free limit is reached (FR-124, BJ-263): a plain fact, plus one
 * calm Pro sentence and "Läs mer" only where `canShowUpsell` allows it. Never a modal.
 */
export function LimitNote({ limit, where, max = 0, onReadMore = openStore }: LimitNoteProps) {
  const t = useT();
  const { spacing } = useTheme();
  const pro = useEntitlements((s) => s.pro);

  useEffect(() => {
    track('limit_hit', { limit });
  }, [limit]);

  const { fact, pitch } = COPY[limit];
  const showPitch = canShowUpsell(where) && (limit === 'pack' || !pro);
  const text = [fact ? t(fact, { max }) : null, showPitch ? t(pitch) : null]
    .filter(Boolean)
    .join(' ');
  if (!text) return null;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}
    >
      <Text color="textMuted">{text}</Text>
      {showPitch ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('upsell.readMore')}
          onPress={onReadMore}
          hitSlop={12}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text color="link" style={{ textDecorationLine: 'underline' }}>
            {t('upsell.readMore')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
