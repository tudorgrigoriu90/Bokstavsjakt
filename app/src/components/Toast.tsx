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

/** Show a toast from anywhere (stores, API error handlers). Text must already be translated. */
export function showToast(text: string, tone: ToastTone = 'info'): void {
  useToasts.getState().show(text, tone);
}

export const TOAST_MS = 3500;

/** Renders the current toast near the top (out of the thumb zone); tap to dismiss. */
export function ToastHost() {
  const current = useToasts((s) => s.current);
  const dismiss = useToasts((s) => s.dismiss);
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!current) return;
    const t = setTimeout(dismiss, TOAST_MS);
    return () => clearTimeout(t);
  }, [current, dismiss]);

  if (!current) return null;
  const [bg, fg] =
    current.tone === 'error'
      ? (['dangerBg', 'dangerText'] as const)
      : current.tone === 'success'
        ? (['successBg', 'successText'] as const)
        : (['surface', 'text'] as const);
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, top: insets.top + spacing.sm }}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        accessibilityLabel={current.text}
        onPress={dismiss}
        style={{
          marginHorizontal: spacing.lg,
          padding: spacing.md,
          backgroundColor: colors[bg],
          borderColor: colors.outline,
          borderWidth: 2,
          borderRadius: radius.md,
        }}
      >
        <Text variant="bodyBold" color={fg}>
          {current.text}
        </Text>
      </Pressable>
    </View>
  );
}
