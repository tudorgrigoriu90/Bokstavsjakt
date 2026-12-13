import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';

import { Card } from '../../components/Card';
import { Text } from '../../components/Text';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { useEntitlements } from '../../stores/entitlements';
import { useTheme } from '../../theme/useTheme';

/** One slow breath of the aura, in ms (owner's variant A, 2026-12-13). */
export const AURA_PULSE_MS = 3000;

export interface StoreTileProps {
  title: string;
  subtitle: string;
  onPress?: () => void;
}

/**
 * The Home store tile (BJ-469). Players without Pro see it wrapped in a golden aura (accent
 * border and glow) that breathes slowly, and a ✦ before the title, so the one purchase entry
 * on Home stands out. It is Home only: never in play, validation or on the podium (FR-124).
 * With reduced motion the aura stays still; Pro players see the plain tile.
 */
export function StoreTile({ title, subtitle, onPress }: StoreTileProps) {
  const pro = useEntitlements((s) => s.pro);
  const reduced = useReducedMotion();
  const { colors, radius, border } = useTheme();
  const [glow] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (pro || reduced) {
      glow.setValue(1);
      return undefined;
    }
    const half = AURA_PULSE_MS / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 0.35, duration: half, useNativeDriver: true }),
        Animated.timing(glow, { toValue: 1, duration: half, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [glow, pro, reduced]);

  const card = (
    <Card raised onPress={onPress} accessibilityLabel={`${title}. ${subtitle}`}>
      <Text variant="h3">{pro ? title : `✦ ${title}`}</Text>
      <Text color="textMuted">{subtitle}</Text>
    </Card>
  );
  if (pro) return <View style={{ flex: 1 }}>{card}</View>;
  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        testID="store-aura"
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          position: 'absolute',
          top: -4,
          left: -4,
          right: -4,
          bottom: -4,
          borderRadius: radius.md + 4,
          borderWidth: border.thick,
          borderColor: colors.accent,
          shadowColor: colors.accent,
          shadowOpacity: 0.9,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 0 },
          elevation: 6,
          opacity: glow,
        }}
      />
      {card}
    </View>
  );
}
