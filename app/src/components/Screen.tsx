import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme/useTheme';

export interface ScreenProps {
  children: ReactNode;
  /** Rendered above the content (e.g. <TopBar/>), outside the scroll view. */
  header?: ReactNode;
  /**
   * Thumb-first primary actions (§9.1): pinned to the bottom, above the safe area and keyboard.
   */
  footer?: ReactNode;
  /** Scrolls the content (default). Use false when the body is a FlatList. */
  scroll?: boolean;
  /** Paints the screen in another color, e.g. the pastel of the category in view (BJ-475). */
  background?: string;
  testID?: string;
}

/** Screen container: themed background, safe areas, keyboard avoidance, bottom action area. */
export function Screen({
  children,
  header,
  footer,
  scroll = true,
  background,
  testID,
}: ScreenProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const pad = {
    paddingHorizontal: spacing.lg,
    paddingTop: header ? spacing.lg : insets.top + spacing.lg,
  };
  return (
    <KeyboardAvoidingView
      testID={testID}
      behavior="padding"
      style={{ flex: 1, backgroundColor: background ?? colors.background }}
    >
      {header}
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[pad, { gap: spacing.md, paddingBottom: spacing.lg, flexGrow: 1 }]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[pad, { flex: 1 }]}>{children}</View>
      )}
      {footer ? (
        <View
          style={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: insets.bottom + spacing.md,
            gap: spacing.sm,
          }}
        >
          {footer}
        </View>
      ) : (
        <View style={{ height: insets.bottom }} />
      )}
    </KeyboardAvoidingView>
  );
}
