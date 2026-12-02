import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '../theme/useTheme';

export type OrnamentKind = 'flower' | 'leaf';

export interface OrnamentProps {
  kind?: OrnamentKind;
  size?: number;
}

/**
 * Original painted-flower / leaf motif (§9.2): simple shapes drawn for this project, decorative
 * only (hidden from screen readers). Use sparingly: onboarding, empty states, podium.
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
      {kind === 'flower' ? (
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
