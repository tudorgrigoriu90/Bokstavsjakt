/**
 * Store purchases (FR-120, FR-122, ADR-0003). The app only talks to the store through this
 * interface; entitlements come from the server (`get_entitlements`), never from the store result.
 */
export interface StoreProduct {
  /** Store product id: `pro`, `all_packs` or `pack_<id>`. */
  id: string;
  /** Localised price string with VAT, exactly as the store formats it ("49,00 kr"). */
  priceString: string;
}

export type PurchaseResult =
  | { status: 'success' }
  | { status: 'cancelled' }
  | { status: 'pending' }
  | { status: 'failed' }
  | { status: 'unavailable' };

/** Thrown when billing cannot be reached (offline, no Play services, store not configured). */
export class PurchasesUnavailableError extends Error {
  override name = 'PurchasesUnavailableError';
}

export interface PurchasesService {
  /** Links store purchases to the Supabase user id so the webhook can grant them. */
  identify(userId: string): Promise<void>;
  /** Products the store knows, with prices; unknown ids are left out. */
  getProducts(ids: readonly string[]): Promise<StoreProduct[]>;
  purchase(productId: string): Promise<PurchaseResult>;
  /** Restores earlier purchases on this store account; true when anything was found. */
  restore(): Promise<boolean>;
}
