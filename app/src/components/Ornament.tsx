import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '../theme/useTheme';

export type OrnamentKind = 'flower' | 'leaf' | 'wreath' | 'straw-star';

export interface OrnamentProps {
  kind?: OrnamentKind;
  size?: number;
}

/**
 * Original painted-flower / leaf motif (§9.2): simple shapes drawn for this project, decorative
 * only (hidden from screen readers). Use sparingly: onboarding, empty states, podium. The seasonal
 * skins (BJ-206, §9.2) add a Midsommar flower wreath and a Jul straw star in the same tokens.
 */
export function Ornament({ kind = 'flower', size = 96 }: OrnamentProps) {
  const { colors } = useTheme();
  const stroke = { stroke: colors.outline, strokeWidth: 2.5 };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`ornament-${kind}`}
    >
      {kind === 'wreath' ? (
        <>
          <Circle cx={48} cy={48} r={30} fill="none" stroke={colors.success} strokeWidth={8} />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const a = (deg * Math.PI) / 180;
            return (
              <Circle
                key={deg}
                cx={48 + 30 * Math.cos(a)}
                cy={48 + 30 * Math.sin(a)}
                r={7}
                fill={deg % 120 === 0 ? colors.primary : colors.accent}
                {...stroke}
              />
            );
          })}
        </>
      ) : kind === 'straw-star' ? (
        <>
          <Path
            d="M48 8 L48 88 M8 48 L88 48 M20 20 L76 76 M76 20 L20 76"
            stroke={colors.accent}
            strokeWidth={7}
            strokeLinecap="round"
          />
          <Path
            d="M48 8 L48 88 M8 48 L88 48 M20 20 L76 76 M76 20 L20 76"
            stroke={colors.outline}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
          <Circle cx={48} cy={48} r={9} fill={colors.primary} {...stroke} />
        </>
      ) : kind === 'flower' ? (
        <>
          <Path
            d="M48 70 C40 80 30 84 22 82 C26 74 36 70 48 70 Z"
            fill={colors.success}
            {...stroke}
          />
          <Path
            d="M48 70 C56 80 66 84 74 82 C70 74 60 70 48 70 Z"
            fill={colors.success}
            {...stroke}
          />
          <Circle cx={48} cy={26} r={12} fill={colors.primary} {...stroke} />
          <Circle cx={48} cy={58} r={12} fill={colors.primary} {...stroke} />
          <Circle cx={32} cy={42} r={12} fill={colors.primary} {...stroke} />
          <Circle cx={64} cy={42} r={12} fill={colors.primary} {...stroke} />
          <Circle cx={48} cy={42} r={9} fill={colors.accent} {...stroke} />
        </>
      ) : (
        <Path
          d="M18 78 C20 40 44 18 80 16 C78 52 56 76 18 78 Z M18 78 L60 36"
          fill={colors.success}
          {...stroke}
        />
      )}
    </Svg>
  );
}
