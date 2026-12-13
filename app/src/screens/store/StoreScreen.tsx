import { ALL_PACKS_PRODUCT_ID, getPacks, ownsPack, PRO_PRODUCT_ID } from '@bokstavsjakt/content';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { track } from '@/analytics';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ListRow, SectionHeader } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { labelText, useLanguage, useT, type TKey } from '@/i18n';
import { openAppDownload } from '@/pro/DownloadApp';
import { purchasesAvailable } from '@/pro/upsell';
import { getPurchases } from '@/purchases';
import type { PurchaseResult, StoreProduct } from '@/purchases/types';
import { useEntitlements, waitForEntitlement } from '@/stores/entitlements';
import { useGameLanguage } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

export type StoreSource = 'home' | 'settings' | 'limit' | 'profile' | 'promo';

export interface StoreScreenProps {
  onBack: () => void;
  /** Where the store was opened from (analytics `store_viewed`). */
  source: StoreSource;
}

const PRO_BENEFITS: readonly TKey[] = [
  'store.proRooms',
  'store.proCustom',
  'store.proSets',
  'store.proStats',
  'store.proSeasonal',
  'store.proBadge',
];

type Load =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; prices: Map<string, string> };

const OUTCOME_TOAST: Record<
  Exclude<PurchaseResult['status'], 'success'>,
  [TKey, 'info' | 'error']
> = {
  cancelled: ['store.cancelled', 'info'],
  pending: ['store.pending', 'info'],
  failed: ['store.failed', 'error'],
  unavailable: ['store.unavailable', 'error'],
};

/**
 * Butik (FR-120, FR-122, docs/design/15-store.md). Prices always come from the store (localised,
 * VAT included); ownership always comes from `get_entitlements`. Never reachable during a game.
 * The browser game sells nothing (BJ-282): it shows where to get the app instead.
 */
export function StoreScreen(props: StoreScreenProps) {
  return purchasesAvailable() ? <AppStore {...props} /> : <WebStore {...props} />;
}

function WebStore({ onBack, source }: StoreScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  useEffect(() => {
    track('store_viewed', { source });
  }, [source]);
  return (
    <Screen header={<TopBar title={t('store.title')} onBack={onBack} backLabel={t('a11y.back')} />}>
      <Card>
        <View style={{ gap: spacing.sm }}>
          <Text variant="h2">{t('store.webTitle')}</Text>
          <Text>{t('store.webBody')}</Text>
          <Button label={t('upsell.download')} onPress={openAppDownload} />
        </View>
      </Card>
      <Text variant="bodyBold">{t('store.noAds')}</Text>
    </Screen>
  );
}

function AppStore({ onBack, source }: StoreScreenProps) {
  const t = useT();
  const language = useLanguage();
  const { spacing } = useTheme();
  const entitlements = useEntitlements();
  // Packs belong to a country (OQ-70): Romania has none yet, so it offers Pro only.
  const lang = useGameLanguage();
  const packs = useMemo(() => getPacks(lang), [lang]);
  const productIds = useMemo(
    () =>
      packs.length > 0
        ? [PRO_PRODUCT_ID, ALL_PACKS_PRODUCT_ID, ...packs.map((p) => p.productId)]
        : [PRO_PRODUCT_ID],
    [packs],
  );
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [slow, setSlow] = useState(false);

  const loadProducts = useCallback(() => {
    getPurchases()
      .getProducts(productIds)
      .then(
        (products: StoreProduct[]) =>
          setLoad({ status: 'ready', prices: new Map(products.map((p) => [p.id, p.priceString])) }),
        () => setLoad({ status: 'unavailable' }),
      );
  }, [productIds]);

  useEffect(() => {
    track('store_viewed', { source });
    loadProducts();
    void useEntitlements.getState().refresh();
  }, [loadProducts, source]);

  const retry = () => {
    setLoad({ status: 'loading' });
    loadProducts();
  };

  const buy = async (productId: string) => {
    setBusy(productId);
    try {
      const result = await getPurchases().purchase(productId);
      if (result.status !== 'success') {
        const [key, tone] = OUTCOME_TOAST[result.status];
        showToast(t(key), tone);
        return;
      }
      track('purchase_completed', { product: productId === PRO_PRODUCT_ID ? 'pro' : 'pack' });
      // The webhook grants the purchase on the server (BJ-260); poll for at most 30 s.
      const granted = await waitForEntitlement(productId);
      setSlow(!granted);
      showToast(t(granted ? 'store.thanks' : 'store.processing'), granted ? 'success' : 'info');
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setRestoring(true);
    try {
      const found = await getPurchases().restore();
      await useEntitlements.getState().refresh();
      setSlow(false);
      showToast(t(found ? 'store.restored' : 'store.nothingToRestore'), found ? 'success' : 'info');
    } catch {
      showToast(t('store.unavailable'), 'error');
    } finally {
      setRestoring(false);
    }
  };

  const prices = load.status === 'ready' ? load.prices : null;
  const proPrice = prices?.get(PRO_PRODUCT_ID);
  const packRows = [
    ...packs.map((p) => ({
      productId: p.productId,
      name: labelText(p.name, language),
      description: labelText(p.description, language),
      owned: ownsPack(p.id, entitlements),
    })),
    {
      productId: ALL_PACKS_PRODUCT_ID,
      name: t('store.allPacks'),
      description: t('store.allPacksDescription'),
      owned: entitlements.allPacks,
    },
  ].filter((row) => prices?.has(row.productId));

  return (
    <Screen header={<TopBar title={t('store.title')} onBack={onBack} backLabel={t('a11y.back')} />}>
      <Card>
        <View accessibilityRole="summary" style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text variant="h2" style={{ flex: 1 }}>
              {t('store.proTitle')}
            </Text>
            {proPrice && !entitlements.pro ? <Text variant="bodyBold">{proPrice}</Text> : null}
          </View>
          {entitlements.pro ? (
            <Text variant="bodyBold">
              {'✓ ' /* i18n-ignore: check glyph */}
              {t('store.proOwned')}
            </Text>
          ) : (
            <>
              <View accessibilityRole="list" style={{ gap: spacing.xs }}>
                {PRO_BENEFITS.map((key) => (
                  <View key={key} style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Text color="success" importantForAccessibility="no">
                      {'✓' /* i18n-ignore: check glyph */}
                    </Text>
                    <Text style={{ flex: 1 }}>{t(key)}</Text>
                  </View>
                ))}
              </View>
              <Text variant="caption" color="textMuted">
                {t('store.proOneTime')}
              </Text>
              <Button
                label={t('store.proBuy')}
                accessibilityLabel={
                  proPrice ? t('store.proBuyA11y', { price: proPrice }) : t('store.proBuy')
                }
                disabled={!proPrice || busy !== null}
                loading={busy === PRO_PRODUCT_ID}
                onPress={() => void buy(PRO_PRODUCT_ID)}
              />
            </>
          )}
        </View>
      </Card>

      {slow ? (
        <Text accessibilityLiveRegion="polite" color="textMuted">
          {t('store.processingSlow')}
        </Text>
      ) : null}
      {load.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel={t('store.priceLoading')} />
      ) : null}
      {load.status === 'unavailable' ? (
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityLiveRegion="polite">{t('store.unavailable')}</Text>
          <Button variant="secondary" label={t('common.retry')} onPress={retry} />
        </View>
      ) : null}

      {packRows.length > 0 ? <SectionHeader title={t('store.packsTitle')} /> : null}
      {packs.length === 0 ? <Text color="textMuted">{t('store.noPacksInCountry')}</Text> : null}
      {packRows.map((row) => {
        const price = prices?.get(row.productId) ?? '';
        return (
          <View key={row.productId}>
            {row.owned ? (
              <ListRow
                label={row.name}
                value={t('store.packOwned')}
                accessibilityLabel={t('store.packOwnedA11y', { name: row.name })}
              />
            ) : (
              <ListRow
                label={row.name}
                value={`${price} · ${t('store.packBuy')}`}
                accessibilityLabel={t('store.packBuyA11y', { name: row.name, price })}
                disabled={busy !== null}
                onPress={() => void buy(row.productId)}
              />
            )}
            <Text variant="caption" color="textMuted">
              {row.description}
            </Text>
          </View>
        );
      })}

      <Text variant="caption" color="textMuted">
        {t('store.pricesInclVat')}
      </Text>
      <Text variant="bodyBold">{t('store.noAds')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('store.restore')}
        accessibilityState={{ busy: restoring, disabled: restoring }}
        disabled={restoring}
        onPress={() => void restore()}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        <Text color="link" style={{ textDecorationLine: 'underline' }}>
          {t('store.restore')}
        </Text>
      </Pressable>
    </Screen>
  );
}
