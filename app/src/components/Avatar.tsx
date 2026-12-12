import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { initialOf } from '../i18n/upper';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface AvatarProps {
  /** SVG markup of the avatar (from @bokstavsjakt/content); falls back to the initial. */
  svg?: string | null;
  /** Used for the fallback initial. */
  name: string;
  /** Screen-reader label, e.g. t('avatar.label', { name }). */
  accessibilityLabel: string;
  size?: number;
  testID?: string;
}

export function Avatar({ svg, name, accessibilityLabel, size = 40, testID }: AvatarProps) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: colors.outline,
        backgroundColor: colors.surfaceAlt,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {svg ? (
        <SvgXml xml={svg} width={size} height={size} />
      ) : (
        <Text variant="h3" color="text" allowFontScaling={false}>
          {initialOf(name)}
        </Text>
      )}
    </View>
  );
}
