import { useState, type ComponentRef, type Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  /** Visible label above the field; also the screen-reader label. */
  label: string;
  /** Error text under the field (announced, shown with an icon, never colour alone). */
  error?: string | null;
  /** Helper / soft warning text under the field. */
  hint?: string | null;
  /** Shows a "3/16" counter when set together with `maxLength`. */
  showCounter?: boolean;
  /** The flashcard input (BJ-466): big centred text on an underline instead of a box. */
  large?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

/**
 * Labelled text input (docs/design/components.md). Never filters or reformats the value while
 * typing, so IME composition and å/ä/ö are never interrupted (NFR-COMP-3); autocorrect is allowed.
 */
export function TextField({
  label,
  error,
  hint,
  showCounter = false,
  large = false,
  onFocus,
  onBlur,
  editable = true,
  ref,
  ...rest
}: TextFieldProps) {
  const { colors, spacing, size, border, fonts, fontSize, radius } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.dangerText : focused ? colors.primary : colors.outline;
  const length = rest.value?.length ?? 0;
  const counter = showCounter && rest.maxLength ? `${length}/${rest.maxLength}` : null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text
        variant="label"
        color="textMuted"
        center={large}
        importantForAccessibility="no-hide-descendants"
      >
        {label}
      </Text>
      <View style={{ justifyContent: 'center' }}>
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
            minHeight: size.button,
            borderWidth: focused || error ? border.thick : border.thin,
            borderColor,
            borderRadius: radius.md,
            backgroundColor: colors.surface,
            color: colors.text,
            paddingHorizontal: spacing.md,
            paddingRight: counter ? spacing.xxxl + spacing.sm : spacing.md,
            paddingVertical: spacing.sm,
            fontFamily: fonts.body,
            fontSize: fontSize.body,
            opacity: editable ? 1 : 0.6,
            ...(large
              ? {
                  minHeight: size.button + spacing.lg,
                  borderWidth: 0,
                  borderBottomWidth: border.thick,
                  borderRadius: 0,
                  backgroundColor: 'transparent',
                  fontFamily: fonts.heading,
                  fontSize: fontSize.h1,
                  textAlign: 'center' as const,
                }
              : null),
          }}
          {...rest}
        />
        {counter ? (
          <Text
            variant="caption"
            color="textMuted"
            importantForAccessibility="no"
            style={{ position: 'absolute', right: spacing.md }}
          >
            {counter}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color="dangerText" accessibilityLiveRegion="polite">
          {'⚠ ' /* i18n-ignore: warning glyph */}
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
