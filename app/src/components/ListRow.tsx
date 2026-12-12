import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { localeOf, useLanguage } from '../i18n';
import { ownCapitals, upperCase } from '../i18n/upper';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export type ListRowTrailing = 'chevron' | 'external' | 'none';

export interface ListRowProps {
  label: string;
  /** Secondary value shown on the right (e.g. "Svenska", "18:00"). */
  value?: string;
  /** Makes the row pressable. Without it the row is plain text. */
  onPress?: () => void;
  /** `link` for rows that leave the app (opens the browser / mail app). */
  role?: 'button' | 'link';
  trailing?: ListRowTrailing;
  /** Danger rows use `dangerText` (e.g. "Radera mina data"). */
  tone?: 'default' | 'danger';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Replaces the value / trailing glyph (e.g. a Switch). */
  right?: ReactNode;
  disabled?: boolean;
  testID?: string;
}

const GLYPHS: Record<ListRowTrailing, string> = { chevron: '›', external: '↗', none: '' };

/** A 56 dp settings/list row (docs/design/components.md: "Toggle row", list rows). */
export function ListRow({
  label,
  value,
  onPress,
  role = 'button',
  trailing = onPress ? 'chevron' : 'none',
  tone = 'default',
  accessibilityLabel,
  accessibilityHint,
  right,
  disabled = false,
  testID,
}: ListRowProps) {
  const { colors, spacing } = useTheme();
  const color = tone === 'danger' ? 'dangerText' : 'text';
  const content = (
    <>
      <Text variant="body" color={color} style={{ flex: 1 }}>
        {label}
      </Text>
      {value !== undefined ? (
        <Text variant="body" color="textMuted">
          {value}
        </Text>
      ) : null}
      {right ??
        (trailing === 'none' ? null : (
          <Text variant="h3" color="textMuted" importantForAccessibility="no">
            {GLYPHS[trailing]}
          </Text>
        ))}
    </>
  );
  const style = {
    minHeight: 56,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
    opacity: disabled ? 0.55 : 1,
  };
  if (!onPress) {
    return (
      <View
        testID={testID}
        style={style}
        accessible={accessibilityLabel !== undefined}
        accessibilityLabel={accessibilityLabel}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}, ${value}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={style}
    >
      {content}
    </Pressable>
  );
}

/** Section heading inside a list ("Profil", "Spelet", …). */
export function SectionHeader({ title }: { title: string }) {
  const { spacing } = useTheme();
  // Greek capitals carry no tonos, which textTransform would keep (OQ-237).
  const locale = localeOf(useLanguage());
  const own = ownCapitals(title);
  return (
    <Text
      variant="label"
      color="textMuted"
      accessibilityRole="header"
      accessibilityLabel={own ? title : undefined}
      style={{ marginTop: spacing.lg, textTransform: own ? 'none' : 'uppercase' }}
    >
      {own ? upperCase(title, locale) : title}
    </Text>
  );
}
