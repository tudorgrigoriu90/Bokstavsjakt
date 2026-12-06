import Purchases from 'react-native-purchases';

import { resetStores } from '../../test/utils';
import { useSession } from '../stores/session';
import { createFakePurchases, FAKE_PRICES } from './fake';
import {
  getPurchases,
  selectPurchases,
  setPurchasesForTests,
  startPurchasesIdentity,
} from './index';
import { createRevenueCatPurchases, purchaseErrorResult } from './revenueCat';
import { PurchasesUnavailableError } from './types';

const RC = jest.mocked(Purchases);

afterEach(() => {
  setPurchasesForTests(null);
  resetStores();
  jest.clearAllMocks();
});

describe('fake purchases', () => {
  it('sells the configured products and records purchases', async () => {
    const fake = createFakePurchases();
    expect(await fake.getProducts(['pro', 'pack_x'])).toEqual([
      { id: 'pro', priceString: FAKE_PRICES.pro },
    ]);
    await fake.identify('u');
    expect(fake.identifiedAs).toBe('u');
    expect(await fake.purchase('pro')).toEqual({ status: 'success' });
    expect(fake.purchased).toEqual(['pro']);
    fake.options.outcome = 'cancelled';
    expect(await fake.purchase('pro')).toEqual({ status: 'cancelled' });
    expect(fake.purchased).toEqual(['pro']);
    expect(await fake.restore()).toBe(false);
    fake.options.unavailable = true;
    await expect(fake.getProducts(['pro'])).rejects.toBeInstanceOf(PurchasesUnavailableError);
  });
});

describe('RevenueCat purchases', () => {
  it('configures once, logs in with the Supabase uid and maps products', async () => {
    RC.getProducts.mockResolvedValueOnce([{ identifier: 'pro', priceString: '49,00 kr' }] as never);
    const rc = createRevenueCatPurchases('goog_public');
    await rc.identify('uid-1');
    expect(RC.configure).toHaveBeenCalledWith({ apiKey: 'goog_public' });
    expect(RC.logIn).toHaveBeenCalledWith('uid-1');
    expect(await rc.getProducts(['pro'])).toEqual([{ id: 'pro', priceString: '49,00 kr' }]);
    expect(RC.getProducts).toHaveBeenCalledWith(['pro'], 'NON_SUBSCRIPTION');
    expect(RC.configure).toHaveBeenCalledTimes(1);
  });

  it('reports billing problems as unavailable', async () => {
    RC.getProducts.mockRejectedValueOnce({ code: '2' });
    await expect(createRevenueCatPurchases('k').getProducts(['pro'])).rejects.toBeInstanceOf(
      PurchasesUnavailableError,
    );
  });

  it('purchases the store product and maps failures', async () => {
    const product = { identifier: 'pro', priceString: '49,00 kr' };
    const rc = createRevenueCatPurchases('k');
    RC.getProducts.mockResolvedValueOnce([product] as never);
    expect(await rc.purchase('pro')).toEqual({ status: 'success' });
    expect(RC.purchaseStoreProduct).toHaveBeenCalledWith(product);
    RC.getProducts.mockResolvedValueOnce([] as never);
    expect(await rc.purchase('pro')).toEqual({ status: 'unavailable' });
    RC.getProducts.mockResolvedValueOnce([product] as never);
    RC.purchaseStoreProduct.mockRejectedValueOnce({ code: '1' });
    expect(await rc.purchase('pro')).toEqual({ status: 'cancelled' });
  });

  it('maps every error code', () => {
    expect(purchaseErrorResult({ code: '1' })).toEqual({ status: 'cancelled' });
    expect(purchaseErrorResult({ code: '20' })).toEqual({ status: 'pending' });
    expect(purchaseErrorResult({ code: '2' })).toEqual({ status: 'unavailable' });
    expect(purchaseErrorResult({ code: '3' })).toEqual({ status: 'unavailable' });
    expect(purchaseErrorResult({ code: '10' })).toEqual({ status: 'unavailable' });
    expect(purchaseErrorResult({ code: '23' })).toEqual({ status: 'unavailable' });
    expect(purchaseErrorResult({ code: '99' })).toEqual({ status: 'failed' });
    expect(purchaseErrorResult(new Error('x'))).toEqual({ status: 'failed' });
  });

  it('restores and reports whether anything was found', async () => {
    const rc = createRevenueCatPurchases('k');
    expect(await rc.restore()).toBe(false);
    RC.restorePurchases.mockResolvedValueOnce({ nonSubscriptionTransactions: [{}] } as never);
    expect(await rc.restore()).toBe(true);
  });
});

describe('selectPurchases', () => {
  it('uses RevenueCat with a platform key, the fake in dev and unavailable in release', async () => {
    const android = selectPurchases(
      { EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: ' goog_x ' },
      'android',
      false,
    );
    await android.identify('u');
    expect(RC.configure).toHaveBeenCalledWith({ apiKey: 'goog_x' });
    const ios = selectPurchases({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_x' }, 'ios', false);
    await ios.identify('u');
    expect(RC.configure).toHaveBeenLastCalledWith({ apiKey: 'appl_x' });

    const dev = selectPurchases({}, 'android', true);
    expect(await dev.getProducts(['pro'])).toHaveLength(1);

    const release = selectPurchases({ EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: ' ' }, 'android', false);
    await expect(release.identify('u')).resolves.toBeUndefined();
    await expect(release.getProducts(['pro'])).rejects.toBeInstanceOf(PurchasesUnavailableError);
    expect(await release.purchase('pro')).toEqual({ status: 'unavailable' });
    await expect(release.restore()).rejects.toBeInstanceOf(PurchasesUnavailableError);
  });

  it('never sells in the browser game, whatever keys or build (BJ-282)', async () => {
    const keys = {
      EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: 'goog_x',
      EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'x',
    };
    for (const dev of [true, false]) {
      const web = selectPurchases(keys, 'web', dev);
      await expect(web.getProducts(['pro'])).rejects.toBeInstanceOf(PurchasesUnavailableError);
      expect(await web.purchase('pro')).toEqual({ status: 'unavailable' });
    }
  });

  it('caches the selected service', () => {
    expect(getPurchases()).toBe(getPurchases());
  });
});

describe('startPurchasesIdentity', () => {
  it('identifies once per user id and retries after a failure', async () => {
    const fake = createFakePurchases();
    const identify = jest.spyOn(fake, 'identify');
    setPurchasesForTests(fake);
    const stop = startPurchasesIdentity();
    expect(identify).not.toHaveBeenCalled();
    identify.mockRejectedValueOnce(new Error('offline'));
    useSession.setState({ userId: 'a' });
    await Promise.resolve();
    await Promise.resolve();
    useSession.setState({ userId: 'a', status: 'ready' });
    expect(identify).toHaveBeenCalledTimes(2);
    useSession.setState({ status: 'idle' });
    expect(identify).toHaveBeenCalledTimes(2);
    stop();
    useSession.setState({ userId: 'b' });
    expect(identify).toHaveBeenCalledTimes(2);
  });

  it('identifies right away when already signed in', () => {
    const fake = createFakePurchases();
    setPurchasesForTests(fake);
    useSession.setState({ userId: 'z' });
    const stop = startPurchasesIdentity();
    expect(fake.identifiedAs).toBe('z');
    stop();
  });
});
