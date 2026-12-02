import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface DialogProps {
  visible: boolean;
  title: string;
  body?: string;
  /** Extra content between the body and the actions. */
  children?: ReactNode;
  /** Buttons, stacked; the primary action last (nearest the thumb). */
  actions: ReactNode;
  /** Called on the back button and on a tap on the scrim. */
  onDismiss: () => void;
  /** Screen-reader label of the scrim (e.g. t('common.close')). */
  dismissLabel: string;
}

/** Bottom sheet dialog (docs/design/components.md "Sheet / Dialog"). */
export function Dialog({
  visible,
  title,
  body,
  children,
  actions,
  onDismiss,
  dismissLabel,
}: DialogProps) {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          testID="dialog-scrim"
          accessibilityRole="button"
          accessibilityLabel={dismissLabel}
          onPress={onDismiss}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.scrim,
            opacity: 0.72,
          }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            borderWidth: 2,
            borderColor: colors.outline,
            padding: spacing.lg,
            paddingBottom: insets.bottom + spacing.lg,
            gap: spacing.md,
          }}
        >
          <Text variant="h2" accessibilityRole="header">
            {title}
          </Text>
          {body ? <Text>{body}</Text> : null}
          {children}
          <View style={{ gap: spacing.sm }}>{actions}</View>
        </View>
      </View>
    </Modal>
  );
}
