import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

interface ToastState {
  current: ToastMessage | null;
  show: (text: string, tone: ToastTone) => void;
  dismiss: () => void;
}

let nextId = 1;

export const useToasts = create<ToastState>()((set) => ({
  current: null,
  show: (text, tone) => set({ current: { id: nextId++, text, tone } }),
  dismiss: () => set({ current: null }),
}));

/** Show a snackbar from anywhere (stores, API error handlers). Text must already be translated. */
export function showToast(text: string, tone: ToastTone = 'info'): void {
  useToasts.getState().show(text, tone);
}

export const TOAST_MS = 4000;

const ICON: Record<ToastTone, string> = { info: '', success: '✓ ', error: '⚠ ' };

/**
 * Snackbar (docs/design/components.md): bottom, above the primary button, inverted colours
 * (`text` background, `background` text), 4 s, announced politely; tap to dismiss.
 */
export function ToastHost() {
  const current = useToasts((s) => s.current);
  const dismiss = useToasts((s) => s.dismiss);
  const { colors, spacing, radius, size } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(dismiss, TOAST_MS);
    return () => clearTimeout(timer);
  }, [current, dismiss]);

  if (!current) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: insets.bottom + size.button + spacing.xl,
      }}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={current.text}
        onPress={dismiss}
        style={{
          marginHorizontal: spacing.lg,
          padding: spacing.md,
          minHeight: size.tap,
          backgroundColor: colors.text,
          borderRadius: radius.md,
        }}
      >
        <Text variant="bodyBold" color="background">
          {ICON[current.tone]}
          {current.text}
        </Text>
      </Pressable>
    </View>
  );
}
