import { useState, type ComponentRef, type Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  /** Visible label above the field; also the screen-reader label. */
  label: string;
  /** Error text under the field (also announced). */
  error?: string | null;
  /** Helper / soft warning text under the field. */
  hint?: string | null;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

/**
 * Labelled text input. Defaults suit Swedish answers: sentence-free capitalisation is left to the
 * caller (`autoCapitalize`), autocorrect is allowed (NFR-COMP-3) and the value is uncontrolled by
 * formatting so IME composition (å/ä/ö) is never interrupted.
 */
export function TextField({
  label,
  error,
  hint,
  onFocus,
  onBlur,
  editable = true,
  ref,
  ...rest
}: TextFieldProps) {
  const { colors, spacing, shape, fonts, fontSize, radius } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.dangerText : focused ? colors.primary : colors.outline;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="label" importantForAccessibility="no-hide-descendants">
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint ?? undefined}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        placeholderTextColor={colors.textMuted}
        maxFontSizeMultiplier={2}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={{
          minHeight: shape.minTouch,
          borderWidth: focused || error ? 3 : 2,
          borderColor,
          borderRadius: radius.md,
          backgroundColor: colors.field,
          color: colors.text,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          fontFamily: fonts.bodySemi,
          fontSize: fontSize.body + 1,
          opacity: editable ? 1 : 0.6,
        }}
        {...rest}
      />
      {error ? (
        <Text variant="caption" color="dangerText" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
