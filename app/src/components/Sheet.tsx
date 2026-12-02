import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReducedMotion } from '../lib/useReducedMotion';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface SheetProps {
  visible: boolean;
  title: string;
  body?: string;
  /** Actions stacked at the bottom, primary last (nearest the thumb). */
  children?: ReactNode;
  /** Back button / scrim tap. Omit to make the sheet non-dismissable (a choice is required). */
  onDismiss?: () => void;
  /** Screen-reader label for the scrim, e.g. t('common.close'). */
  dismissLabel?: string;
  testID?: string;
}

/**
 * Bottom sheet / dialog (docs/design/components.md): surface with large top corners over a 72 %
 * scrim; the title is a header so it is announced when the sheet opens.
 */
export function Sheet({
  visible,
  title,
  body,
  children,
  onDismiss,
  dismissLabel,
  testID,
}: SheetProps) {
  const { colors, spacing, radius, border } = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? 'fade' : 'slide'}
      onRequestClose={() => onDismiss?.()}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          testID={testID ? `${testID}-scrim` : undefined}
          accessibilityRole={onDismiss ? 'button' : undefined}
          accessibilityLabel={onDismiss ? dismissLabel : undefined}
          importantForAccessibility={onDismiss ? 'yes' : 'no-hide-descendants'}
          disabled={!onDismiss}
          onPress={onDismiss}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: colors.scrim,
            opacity: 0.72,
          }}
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            borderColor: colors.outline,
            borderWidth: border.thin,
            borderBottomWidth: 0,
            padding: spacing.lg,
            paddingBottom: insets.bottom + spacing.lg,
            gap: spacing.md,
          }}
        >
          <Text variant="h2" accessibilityRole="header">
            {title}
          </Text>
          {body ? <Text>{body}</Text> : null}
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}
