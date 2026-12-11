import { getAvatar } from '@bokstavsjakt/content';
import type { PlayerView, RpcResponse } from '@bokstavsjakt/protocol';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { Text } from '@/components/Text';
import { useT, type Translate } from '@/i18n';
import { openInNewTab } from '@/lib/searchLink';
import { useTheme } from '@/theme/useTheme';

export type ReviewGroup = RpcResponse<'get_review'>['groups'][number];

/** Avatars shown per card before "+N". */
const MAX_AVATARS = 3;

/** "Alex", "Alex och Sam", "Alex, Sam och Kim". */
export function joinNames(t: Translate, names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${t('common.and')} ${names[names.length - 1]}`;
}

export interface ReviewCardProps {
  group: ReviewGroup;
  players: ReadonlyMap<string, PlayerView>;
  meId: string;
  reported: boolean;
  locked: boolean;
  onToggle: (key: string) => void;
  /** Host override (BJ-184): the host may approve or reject others' disputed answers. */
  hostCanDecide?: boolean;
  /** The host's override for this group: true approved, false rejected, null none. */
  hostDecision?: boolean | null;
  onHostDecide?: (group: ReviewGroup, valid: boolean | null) => void;
  /** BJ-417: a Google search for the category and this answer (room language); none if masked. */
  searchUrl?: string;
}

/**
 * One answer group on the validation screen (docs/design/10): avatars, the text, ×N, "✓ Känt
 * ord", and the "Rapportera" switch. Own answers and auto-invalid answers (struck through with a
 * reason) have no switch. State is always icon + text, never colour alone (NFR-ACC-2).
 */
export const ReviewCard = memo(function ReviewCard({
  group,
  players,
  meId,
  reported,
  locked,
  onToggle,
  hostCanDecide = false,
  hostDecision = null,
  onHostDecide,
  searchUrl,
}: ReviewCardProps) {
  const t = useT();
  const { colors, spacing, radius, border } = useTheme();
  const mine = group.userIds.includes(meId);
  const authors = group.userIds.map((id) => players.get(id));
  const names = authors.map((p) => p?.nickname ?? t('review.formerPlayer'));
  const invalidLabel =
    group.autoInvalid === 'wrong_letter'
      ? t('review.wrongLetter')
      : group.autoInvalid === 'profanity'
        ? t('review.masked')
        : null;
  const reportable = !mine && group.autoInvalid === null;
  const label = t('a11y.review.answer', {
    text: group.autoInvalid === 'profanity' ? t('review.masked') : group.display,
    names: joinNames(t, names),
    known: group.knownWord ? t('a11y.review.known') : '',
  });
  return (
    <View
      testID={`review-${group.key}`}
      style={{
        borderWidth: border.thin,
        borderColor: colors.outline,
        borderRadius: radius.md,
        backgroundColor: reported ? colors.dangerBg : colors.surface,
        padding: spacing.md,
        gap: spacing.sm,
        marginBottom: spacing.sm,
      }}
    >
      <View
        accessible
        accessibilityLabel={label}
        style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}
      >
        <View style={{ flexDirection: 'row' }}>
          {authors.slice(0, MAX_AVATARS).map((p, i) => (
            <View key={group.userIds[i]} style={{ marginLeft: i === 0 ? 0 : -8 }}>
              <Avatar
                svg={p ? getAvatar(p.avatar)?.svg : null}
                name={names[i] ?? ''}
                accessibilityLabel={t('a11y.avatar', { name: names[i] ?? '' })}
                size={32}
              />
            </View>
          ))}
          {authors.length > MAX_AVATARS ? (
            <Text variant="caption" style={{ alignSelf: 'center', marginLeft: spacing.xs }}>
              {t('review.more', { count: authors.length - MAX_AVATARS })}
            </Text>
          ) : null}
        </View>
        <Text
          variant="bodyBold"
          style={{
            flexShrink: 1,
            textDecorationLine: group.autoInvalid ? 'line-through' : 'none',
          }}
        >
          {group.display}
        </Text>
        {group.userIds.length > 1 ? (
          <Badge label={t('review.count', { count: group.userIds.length })} />
        ) : null}
        {group.knownWord ? <Badge variant="known" label={t('review.knownWord')} /> : null}
        {invalidLabel ? <Badge variant="invalid" label={invalidLabel} /> : null}
        {mine ? (
          <Text variant="caption" color="textMuted">
            {t('review.yours')}
          </Text>
        ) : null}
        {reportable && hostDecision !== null ? (
          <Badge
            variant="override"
            label={hostDecision ? t('review.host.approved') : t('review.host.rejected')}
          />
        ) : null}
      </View>
      {searchUrl && group.autoInvalid !== 'profanity' ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('a11y.review.searchA11y', { text: group.display })}
          onPress={() => openInNewTab(searchUrl)}
          style={{ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' }}
        >
          <Text variant="label" color="link">
            {`🔎 ${t('review.search')} ↗` /* i18n-ignore: search and new-tab glyphs */}
          </Text>
        </Pressable>
      ) : null}
      {reportable && hostCanDecide && onHostDecide ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {([true, false] as const).map((valid) => {
            const selected = hostDecision === valid;
            return (
              <Pressable
                key={String(valid)}
                accessibilityRole="button"
                accessibilityLabel={t(
                  valid ? 'review.host.approveA11y' : 'review.host.rejectA11y',
                  {
                    text: group.display,
                  },
                )}
                accessibilityState={{ selected }}
                onPress={() => onHostDecide(group, selected ? null : valid)}
                style={{
                  minHeight: 48,
                  justifyContent: 'center',
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.pill,
                  borderWidth: selected ? border.thick : border.thin,
                  borderColor: selected ? colors.text : colors.outline,
                  backgroundColor: selected ? colors.surfaceAlt : colors.surface,
                }}
              >
                <Text variant="label">
                  {
                    valid
                      ? `✓ ${t('review.host.approve')}` /* i18n-ignore: check glyph */
                      : `✕ ${t('review.host.reject')}` /* i18n-ignore: cross glyph */
                  }
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {reportable ? (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={t('a11y.review.reportToggle', { text: group.display })}
          accessibilityState={{ checked: reported, disabled: locked }}
          disabled={locked}
          onPress={() => onToggle(group.key)}
          style={{
            alignSelf: 'flex-end',
            minHeight: 48,
            justifyContent: 'center',
            paddingHorizontal: spacing.md,
            borderRadius: radius.pill,
            borderWidth: border.thin,
            borderColor: reported ? colors.dangerText : colors.outline,
            backgroundColor: reported ? colors.dangerBg : colors.surface,
            opacity: locked ? 0.6 : 1,
          }}
        >
          <Text variant="label" color={reported ? 'dangerText' : 'text'}>
            {
              reported
                ? `⚑ ${t('review.reported')} ✓` /* i18n-ignore: flag and check glyphs */
                : `⚑ ${t('review.report')}` /* i18n-ignore: flag glyph */
            }
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});
