import { ROOM_CODE_LENGTH } from '@bokstavsjakt/game-core';
import { useRef, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Text } from '../../components/Text';
import { useT } from '../../i18n';
import { filterCodeInput } from '../../lib/invite';
import { useTheme } from '../../theme/useTheme';

export interface CodeInputProps {
  value: string;
  /** The tidied code and whether characters were rejected (docs/design/05). */
  onChange: (code: string, rejected: boolean) => void;
  onSubmit: () => void;
  editable: boolean;
  error: boolean;
}

/**
 * The 6-box room code field. Visually six boxes; for screen readers and the keyboard it is one
 * text input labelled "Rumskod" whose value is read as separate characters.
 */
export function CodeInput({ value, onChange, onSubmit, editable, error }: CodeInputProps) {
  const t = useT();
  const { colors, spacing, radius, border, fonts, fontSize } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const boxes = Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => value[i] ?? '');

  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="label" color="textMuted" importantForAccessibility="no-hide-descendants">
        {t('join.code')}
      </Text>
      <Pressable
        importantForAccessibility="no"
        accessible={false}
        onPress={() => input.current?.focus()}
        style={{ flexDirection: 'row', gap: spacing.xs }}
      >
        {boxes.map((ch, i) => (
          <View
            key={i}
            importantForAccessibility="no-hide-descendants"
            style={{
              flex: 1,
              maxWidth: 56,
              height: 56,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.md,
              borderWidth: i === value.length || error ? border.thick : border.thin,
              borderColor: error
                ? colors.dangerText
                : i === value.length
                  ? colors.primary
                  : colors.outline,
              backgroundColor: colors.surface,
            }}
          >
            <Text style={{ fontFamily: fonts.heading, fontSize: fontSize.h1 }}>{ch}</Text>
          </View>
        ))}
        <TextInput
          ref={input}
          testID="code-input"
          accessibilityLabel={t('join.code')}
          accessibilityHint={t('join.codeHelp')}
          accessibilityValue={{ text: [...value].join(' ') }}
          value={value}
          editable={editable}
          onChangeText={(text) => {
            const { code, rejected } = filterCodeInput(text);
            onChange(code, rejected);
          }}
          onSubmitEditing={onSubmit}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          returnKeyType="go"
          caretHidden
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            opacity: 0.02,
            color: colors.text,
          }}
        />
      </Pressable>
    </View>
  );
}
