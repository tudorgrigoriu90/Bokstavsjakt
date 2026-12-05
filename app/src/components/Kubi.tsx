import { KUBI_FRONT, KUBI_VIEWBOX, kubiSvg, type KubiPose } from '@bokstavsjakt/content';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

export interface KubiProps {
  pose?: KubiPose;
  /** Drawn on the front face when `pose` is `letter` (Å/Ä/Ö from the font glyph). */
  letter?: string;
  /** Width and height in dp. */
  size?: number;
  /** Without a label Kubi is decorative and hidden from screen readers. */
  accessibilityLabel?: string;
  testID?: string;
}

const SVG_CACHE = new Map<KubiPose, string>();
function markup(pose: KubiPose): string {
  let svg = SVG_CACHE.get(pose);
  if (svg === undefined) {
    svg = kubiSvg(pose);
    SVG_CACHE.set(pose, svg);
  }
  return svg;
}

/**
 * Kubi, the letter cube mascot (BJ-339): original SVG artwork from @bokstavsjakt/content in the
 * Dala palette. The `letter` pose shows a letter on the front face, in the display font.
 */
export function Kubi({ pose = 'idle', letter, size = 120, accessibilityLabel, testID }: KubiProps) {
  const { colors, fonts } = useTheme();
  const unit = size / KUBI_VIEWBOX;
  const front = KUBI_FRONT.size * unit;
  const label = accessibilityLabel !== undefined;
  return (
    <View
      testID={testID}
      accessible={label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={{ width: size, height: size }}
    >
      <View testID={`kubi-${pose}`}>
        <SvgXml xml={markup(pose)} width={size} height={size} />
      </View>
      {pose === 'letter' && letter !== undefined ? (
        <View
          style={{
            position: 'absolute',
            left: KUBI_FRONT.x * unit,
            top: KUBI_FRONT.y * unit,
            width: front,
            height: front,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            testID={testID ? `${testID}-glyph` : undefined}
            allowFontScaling={false}
            style={{
              fontFamily: fonts.display,
              fontSize: Math.round(front * 0.6),
              lineHeight: Math.round(front * 0.75),
              color: colors.onPrimary,
            }}
          >
            {letter}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
