import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, View } from 'react-native';

import { Button } from '../components/Button';
import { Text } from '../components/Text';
import { useT, type TKey } from '../i18n';
import { useReducedMotion } from '../lib/useReducedMotion';
import { getPurchases } from '../purchases';
import { deckColor } from '../screens/round/CategoryDeck';
import { motion } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** The Pro product id (same as the store). */
const PRO_PRODUCT_ID = 'pro';

/** One card per Pro benefit (FR-121), in the owner's order; the last card holds the buy button. */
const BENEFITS: readonly { title: TKey; body: TKey; icon: string }[] = [
  { title: 'promo.rooms.title', body: 'promo.rooms.body', icon: '👥' },
  { title: 'promo.pass.title', body: 'promo.pass.body', icon: '📱' },
  { title: 'promo.custom.title', body: 'promo.custom.body', icon: '✏️' },
  { title: 'promo.sets.title', body: 'promo.sets.body', icon: '🗂️' },
  { title: 'promo.stats.title', body: 'promo.stats.body', icon: '📊' },
  { title: 'promo.seasons.title', body: 'promo.seasons.body', icon: '🍂' },
  { title: 'promo.badge.title', body: 'promo.badge.body', icon: '✦' },
];

export interface ProPromoProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * The Pro benefits carousel shown when a player without Pro opens the app (BJ-470): one pastel
 * card per benefit, "Inte nu" and ✕ to leave, and on the last card "Ta Pro – price", which opens
 * the store (the purchase and its outcomes live there). Only ever shown on Home at launch, never
 * in play, validation or on the podium (FR-124).
 */
export function ProPromo({ visible, onClose }: ProPromoProps) {
  const t = useT();
  const reduced = useReducedMotion();
  const { colors, radius, spacing } = useTheme();
  const [index, setIndex] = useState(0);
  const [price, setPrice] = useState<string | null>(null);
  const [anim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    getPurchases()
      .getProducts([PRO_PRODUCT_ID])
      .then(
        (products) => {
          if (alive) setPrice(products.find((p) => p.id === PRO_PRODUCT_ID)?.priceString ?? null);
        },
        () => undefined,
      );
    return () => {
      alive = false;
    };
  }, [visible]);

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? motion.reduced.normal : motion.normal,
      useNativeDriver: true,
    }).start();
  }, [index, reduced, anim]);

  if (!visible) return null;
  const card = BENEFITS[index] ?? BENEFITS[0];
  if (!card) return null;
  const last = index === BENEFITS.length - 1;
  const translateX = reduced ? 0 : anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  const buy = () => {
    onClose();
    router.push({ pathname: '/store', params: { from: 'promo' } });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', padding: spacing.lg }}>
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.scrim,
            opacity: 0.72,
          }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            borderWidth: 2,
            borderColor: colors.accent,
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text variant="h2" accessibilityRole="header" style={{ flex: 1 }}>
              {t('promo.title')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={onClose}
              hitSlop={12}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="h3" importantForAccessibility="no">
                ✕
              </Text>
            </Pressable>
          </View>
          <Text color="textMuted">{t('promo.subtitle')}</Text>
          <Animated.View
            testID="promo-card"
            style={{
              backgroundColor: deckColor(colors, index),
              borderRadius: radius.lg,
              padding: spacing.xl,
              minHeight: 200,
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.md,
              opacity: anim,
              transform: [{ translateX }],
            }}
          >
            <Text variant="h1" importantForAccessibility="no">
              {card.icon}
            </Text>
            <Text variant="h3" center>
              {t(card.title)}
            </Text>
            <Text center>{t(card.body)}</Text>
          </Animated.View>
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={t('promo.page', { n: index + 1, total: BENEFITS.length })}
            style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}
          >
            {BENEFITS.map((b, i) => (
              <View
                key={b.title}
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: radius.pill,
                  borderWidth: 2,
                  borderColor: colors.outline,
                  backgroundColor: i === index ? colors.outline : 'transparent',
                }}
              />
            ))}
          </View>
          {last ? (
            <Button
              label={price ? t('promo.cta', { price }) : t('promo.ctaNoPrice')}
              onPress={buy}
            />
          ) : (
            <Button label={t('common.next')} onPress={() => setIndex(index + 1)} />
          )}
          <Button variant="link" label={t('promo.notNow')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
