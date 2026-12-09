import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Text } from 'react-native';

import { analytics } from '@/analytics';
import { setPurchasesForTests } from '@/purchases';
import { createFakePurchases } from '@/purchases/fake';
import { resetEntitlementsForTests } from '@/stores/entitlements';

import StoreRoute from '../../app/store';
import { fakeSupabase } from '../utils';

function Stub() {
  return <Text>stub</Text>;
}

let trackSpy: jest.SpyInstance;
beforeEach(() => {
  setPurchasesForTests(createFakePurchases());
  fakeSupabase({
    get_entitlements: () => ({
      pro: false,
      packs: [],
      allPacks: false,
      club: false,
      clubExpiresAt: null,
    }),
  });
  trackSpy = jest.spyOn(analytics, 'track');
});
afterEach(() => {
  trackSpy.mockRestore();
  setPurchasesForTests(null);
  resetEntitlementsForTests();
});

describe('store route', () => {
  it('passes a known source and goes back', async () => {
    await renderRouter({ index: Stub, store: StoreRoute }, { initialUrl: '/' });
    await act(() => router.push('/store?from=limit'));
    expect(trackSpy).toHaveBeenCalledWith('store_viewed', { source: 'limit' });
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/');
  });

  it('knows the profile source (extended stats teaser, BJ-272)', async () => {
    await renderRouter({ store: StoreRoute }, { initialUrl: '/store?from=profile' });
    expect(trackSpy).toHaveBeenCalledWith('store_viewed', { source: 'profile' });
  });

  it('falls back to home for an unknown source', async () => {
    await renderRouter({ store: StoreRoute }, { initialUrl: '/store?from=evil' });
    expect(trackSpy).toHaveBeenCalledWith('store_viewed', { source: 'home' });
  });
});
