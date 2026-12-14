import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, ScrollView, View } from 'react-native';

import { Button } from '../components/Button';
import { Text } from '../components/Text';
import { useT, type TKey } from '../i18n';
import { getPurchases } from '../purchases';
import { deckColor } from '../screens/round/CategoryDeck';
import { shape } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** The Pro product id (same as the store). */
const PRO_PRODUCT_ID = 'pro';

/** One flash card per Pro benefit (FR-121), in the owner's order. */
const BENEFITS: readonly { title: TKey; body: TKey; icon: string }[] = [
  { title: 'promo.rooms.title', body: 'promo.rooms.body', icon: '👥' },
  { title: 'promo.pass.title', body: 'promo.pass.body', icon: '📱' },
  { title: 'promo.custom.title', body: 'promo.custom.body', icon: '✏️' },
  { title: 'promo.sets.title', body: 'promo.sets.body', icon: '🗂️' },
  { title: 'promo.stats.title', body: 'promo.stats.body', icon: '📊' },
  { title: 'promo.seasons.title', body: 'promo.seasons.body', icon: '🍂' },
  { title: 'promo.badge.title', body: 'promo.badge.body', icon: '✦' },
];

/** Share of the carousel's width one card takes, so the next card peeks in and invites a swipe. */
const CARD_SHARE = 0.84;
/** Card width before the carousel has measured itself. */
const FALLBACK_CARD = 260;

export interface ProPromoProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * The Pro benefits shown when a player without Pro opens the app (BJ-470): pastel flash cards,
 * one per benefit, swiped left and right (BJ-474, owner request 2026-12-14). "Jag vill ha Pro –
 * price" is the only button and opens the store, where the purchase and its outcomes live;
 * "Inte nu" (and Android's back) closes. Screen readers step the cards with the dots' adjustable
 * control. Only ever shown on Home at launch, never in play, validation or on the podium (FR-124).
 */
export function ProPromo({ visible, onClose }: ProPromoProps) {
  const t = useT();
  const { colors, radius, spacing } = useTheme();
  const [index, setIndex] = useState(0);
  const [price, setPrice] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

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

  if (!visible) return null;
  const cardWidth = width > 0 ? Math.round(width * CARD_SHARE) : FALLBACK_CARD;
  const step = cardWidth + spacing.md;
  const last = BENEFITS.length - 1;
  const show = (i: number) => {
    const next = Math.max(0, Math.min(last, i));
    setIndex(next);
    list.current?.scrollTo({ x: next * step, animated: true });
  };
  const buy = () => {
    onClose();
    router.push({ pathname: '/store', params: { from: 'promo' } });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', paddingVertical: spacing.lg }}>
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.scrim,
            opacity: 0.8,
          }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            borderWidth: 2,
            borderColor: colors.accent,
            marginHorizontal: spacing.md,
            paddingVertical: spacing.lg,
            gap: spacing.md,
          }}
        >
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
            <Text variant="h2" accessibilityRole="header" center>
              {t('promo.title')}
            </Text>
            <Text color="textMuted" center>
              {t('promo.subtitle')}
            </Text>
          </View>
          <ScrollView
            ref={list}
            testID="promo-cards"
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={step}
            decelerationRate="fast"
            scrollEventThrottle={32}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            onScroll={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / step);
              setIndex(Math.max(0, Math.min(last, i)));
            }}
            contentContainerStyle={{
              paddingHorizontal: Math.max(spacing.md, (width - cardWidth) / 2),
              gap: spacing.md,
            }}
          >
            {BENEFITS.map((b, i) => (
              <View
                key={b.title}
                style={{
                  width: cardWidth,
                  marginRight: shape.shadowOffset,
                  marginBottom: shape.shadowOffset,
                }}
              >
                <View
                  style={{
                    position: 'absolute',
                    left: shape.shadowOffset,
                    top: shape.shadowOffset,
                    right: -shape.shadowOffset,
                    bottom: -shape.shadowOffset,
                    borderRadius: radius.lg,
                    backgroundColor: colors.shadow,
                  }}
                />
                <View
                  style={{
                    backgroundColor: deckColor(colors, i),
                    borderRadius: radius.lg,
                    borderWidth: 2,
                    borderColor: colors.outline,
                    padding: spacing.lg,
                    minHeight: 260,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: spacing.md,
                  }}
                >
                  <View
                    style={{
                      width: 88,
                      height: 88,
                      borderRadius: radius.pill,
                      borderWidth: 2,
                      borderColor: colors.outline,
                      backgroundColor: colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text variant="h1" importantForAccessibility="no">
                      {b.icon}
                    </Text>
                  </View>
                  <Text variant="h3" center>
                    {t(b.title)}
                  </Text>
                  <Text center>{t(b.body)}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t('promo.page', { n: index + 1, total: BENEFITS.length })}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) =>
              show(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
            }
            style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}
          >
            {BENEFITS.map((b, i) => (
              <View
                key={b.title}
                style={{
                  width: i === index ? 22 : 10,
                  height: 10,
                  borderRadius: radius.pill,
                  borderWidth: 2,
                  borderColor: colors.outline,
                  backgroundColor: i === index ? colors.accent : 'transparent',
                }}
              />
            ))}
          </View>
          <Text variant="caption" color="textMuted" center importantForAccessibility="no">
            {t('promo.swipe')}
          </Text>
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
            <Button
              label={price ? t('promo.cta', { price }) : t('promo.ctaNoPrice')}
              onPress={buy}
            />
            <Button variant="link" label={t('promo.notNow')} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
