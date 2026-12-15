import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../components/Button';
import { FlashCards } from '../components/FlashCards';
import { Text } from '../components/Text';
import { useT, type TKey } from '../i18n';
import { getPurchases } from '../purchases';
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
  const [price, setPrice] = useState<string | null>(null);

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
  const buy = () => {
    onClose();
    router.push({ pathname: '/store', params: { from: 'promo' } });
  };

  return (
    <FlashCards
      testID="promo-cards"
      title={t('promo.title')}
      subtitle={t('promo.subtitle')}
      cards={BENEFITS.map((b) => ({
        key: b.title,
        title: t(b.title),
        body: t(b.body),
        art: <IconCircle icon={b.icon} />,
      }))}
      pageLabel={(n, total) => t('promo.page', { n, total })}
      swipeHint={t('promo.swipe')}
      onClose={onClose}
      footer={
        <>
          <Button label={price ? t('promo.cta', { price }) : t('promo.ctaNoPrice')} onPress={buy} />
          <Button variant="link" label={t('promo.notNow')} onPress={onClose} />
        </>
      }
    />
  );
}

/** A benefit's icon in a white circle on its pastel card. */
function IconCircle({ icon }: { icon: string }) {
  const { colors, radius } = useTheme();
  return (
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
        {icon}
      </Text>
    </View>
  );
}
