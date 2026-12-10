import { getAvatar } from '@bokstavsjakt/content';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

export interface Person {
  userId: string;
  nickname: string | null;
  avatar: string | null;
}

/** The name to show for a player whose profile has no nickname yet. */
export function useDisplayName(): (p: Person) => string {
  const t = useT();
  return (p) => p.nickname ?? t('friends.unknown');
}

/** Avatar, a line of text and actions on the right (BJ-223). */
export function PersonRow({
  person,
  text,
  children,
  testID,
}: {
  person: Person;
  text: string;
  children?: ReactNode;
  testID?: string;
}) {
  const { spacing } = useTheme();
  const name = useDisplayName()(person);
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}
    >
      <Avatar
        svg={person.avatar ? getAvatar(person.avatar)?.svg : null}
        name={name}
        accessibilityLabel=""
        size={32}
      />
      <Text style={{ flex: 1, minWidth: 120 }}>{text}</Text>
      <View style={{ flexDirection: 'row', gap: spacing.xs }}>{children}</View>
    </View>
  );
}
