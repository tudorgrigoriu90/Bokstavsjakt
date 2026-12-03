import {
  PurchasesUnavailableError,
  type PurchaseResult,
  type PurchasesService,
  type StoreProduct,
} from './types';

export interface FakePurchasesOptions {
  /** Products the fake store sells (id → price string). */
  products?: Record<string, string>;
  /** Outcome of the next purchases (default success). */
  outcome?: PurchaseResult['status'];
  /** Whether restore finds anything. */
  restoreFinds?: boolean;
  /** Simulates "billing unavailable" for product loading. */
  unavailable?: boolean;
}

/** Example prices for dev builds without a store key; real prices always come from the store. */
export const FAKE_PRICES: Record<string, string> = {
  pro: '49,00 kr',
  all_packs: '79,00 kr',
};

export interface FakePurchases extends PurchasesService {
  options: FakePurchasesOptions;
  purchased: string[];
  identifiedAs: string | null;
}

/** In-memory store for tests and dev builds without RevenueCat keys. */
export function createFakePurchases(options: FakePurchasesOptions = {}): FakePurchases {
  const fake: FakePurchases = {
    options,
    purchased: [],
    identifiedAs: null,
    identify(userId) {
      fake.identifiedAs = userId;
      return Promise.resolve();
    },
    getProducts(ids): Promise<StoreProduct[]> {
      if (fake.options.unavailable) return Promise.reject(new PurchasesUnavailableError());
      const prices = fake.options.products ?? FAKE_PRICES;
      return Promise.resolve(
        ids.flatMap((id) => {
          const price = prices[id];
          return price ? [{ id, priceString: price }] : [];
        }),
      );
    },
    purchase(productId) {
      const status = fake.options.outcome ?? 'success';
      if (status === 'success') fake.purchased.push(productId);
      return Promise.resolve({ status });
    },
    restore() {
      return Promise.resolve(fake.options.restoreFinds ?? false);
    },
  };
  return fake;
}
