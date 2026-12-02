import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from './Button';
import { Screen } from './Screen';
import { Text } from './Text';

export interface StateAction {
  label: string;
  onPress: () => void;
  loading?: boolean;
}

export interface StateScreenProps {
  title: string;
  body?: string;
  /** Optional calm note under the body (e.g. the room-full Pro note, only where allowed). */
  note?: string;
  /** Icon or ornament above the title (decorative). */
  icon?: ReactNode;
  primary?: StateAction;
  secondary?: StateAction;
  header?: ReactNode;
  testID?: string;
}

/**
 * Full-screen error / empty state template (docs/design/19-errors-empty.md): ornament, h1 title,
 * one-sentence body, primary action in the bottom zone and an optional tertiary action.
 */
export function StateScreen({
  title,
  body,
  note,
  icon,
  primary,
  secondary,
  header,
  testID,
}: StateScreenProps) {
  return (
    <Screen
      header={header}
      testID={testID}
      footer={
        primary || secondary ? (
          <>
            {primary ? (
              <Button label={primary.label} onPress={primary.onPress} loading={primary.loading} />
            ) : null}
            {secondary ? (
              <Button variant="tertiary" label={secondary.label} onPress={secondary.onPress} />
            ) : null}
          </>
        ) : undefined
      }
    >
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 }}>
        {icon ? <View importantForAccessibility="no-hide-descendants">{icon}</View> : null}
        <Text variant="h1" center accessibilityRole="header">
          {title}
        </Text>
        {body ? <Text center>{body}</Text> : null}
        {note ? (
          <Text center color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
