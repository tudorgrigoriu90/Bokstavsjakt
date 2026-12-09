import { AVATARS } from '@bokstavsjakt/content';
import { Pressable, View } from 'react-native';

import { labelText, useLanguage, useT } from '../i18n';
import { useTheme } from '../theme/useTheme';
import { Avatar } from './Avatar';
import { Text } from './Text';

export interface AvatarPickerProps {
  value: string;
  onChange: (id: string) => void;
}

const ITEM = 56;

/**
 * Grid of the original avatar set (≥ 24). Each item is a radio with its description; the
 * selected one has a thick Dalaröd ring and a check (never colour alone).
 */
export function AvatarPicker({ value, onChange }: AvatarPickerProps) {
  const t = useT();
  const language = useLanguage();
  const { colors, spacing, border, radius } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      testID="avatar-picker"
      accessibilityLabel={t('onboarding.profile.avatar')}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' }}
    >
      {AVATARS.map((avatar, i) => {
        const selected = avatar.id === value;
        const label = t('onboarding.profile.avatarItem', {
          n: i + 1,
          description: labelText(avatar.label, language),
        });
        return (
          <Pressable
            key={avatar.id}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: selected, selected }}
            onPress={() => onChange(avatar.id)}
            testID={`avatar-${avatar.id}`}
            style={{
              width: ITEM + 8,
              height: ITEM + 8,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.pill,
              borderWidth: selected ? border.thick : 0,
              borderColor: colors.primary,
            }}
          >
            <View importantForAccessibility="no-hide-descendants">
              <Avatar svg={avatar.svg} name={label} accessibilityLabel={label} size={ITEM} />
            </View>
            {selected ? (
              <View
                importantForAccessibility="no-hide-descendants"
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: colors.primary,
                  borderColor: colors.outline,
                  borderWidth: 2,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="caption" color="onPrimary" allowFontScaling={false}>
                  {'✓' /* i18n-ignore: check glyph */}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
