import Purchases, { PRODUCT_CATEGORY, PURCHASES_ERROR_CODE } from 'react-native-purchases';

import {
  PurchasesUnavailableError,
  type PurchaseResult,
  type PurchasesService,
  type StoreProduct,
} from './types';

const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([
  PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR,
  PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED_ERROR,
  PURCHASES_ERROR_CODE.NETWORK_ERROR,
  PURCHASES_ERROR_CODE.CONFIGURATION_ERROR,
]);

function errorCode(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'code' in err
    ? String((err as { code: unknown }).code)
    : undefined;
}

/** Maps a RevenueCat purchase error to a calm UI outcome. */
export function purchaseErrorResult(err: unknown): PurchaseResult {
  const code = errorCode(err);
  if (code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return { status: 'cancelled' };
  if (code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { status: 'pending' };
  if (code !== undefined && UNAVAILABLE_CODES.has(code)) return { status: 'unavailable' };
  return { status: 'failed' };
}

/**
 * RevenueCat implementation (ADR-0003). The public SDK key is not a secret. The app user id is
 * the Supabase uid (`logIn`), so the `revenuecat-webhook` Edge Function grants the entitlement.
 */
export function createRevenueCatPurchases(apiKey: string): PurchasesService {
  let configured = false;
  const ensure = () => {
    if (!configured) {
      Purchases.configure({ apiKey });
      configured = true;
    }
  };
  return {
    async identify(userId) {
      ensure();
      await Purchases.logIn(userId);
    },
    async getProducts(ids): Promise<StoreProduct[]> {
      ensure();
      try {
        const products = await Purchases.getProducts([...ids], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
        return products.map((p) => ({ id: p.identifier, priceString: p.priceString }));
      } catch (err) {
        throw new PurchasesUnavailableError(String(errorCode(err)));
      }
    },
    async purchase(productId) {
      ensure();
      try {
        const [product] = await Purchases.getProducts(
          [productId],
          PRODUCT_CATEGORY.NON_SUBSCRIPTION,
        );
        if (!product) return { status: 'unavailable' };
        await Purchases.purchaseStoreProduct(product);
        return { status: 'success' };
      } catch (err) {
        return purchaseErrorResult(err);
      }
    },
    async restore() {
      ensure();
      const info = await Purchases.restorePurchases();
      return info.nonSubscriptionTransactions.length > 0;
    },
  };
}
