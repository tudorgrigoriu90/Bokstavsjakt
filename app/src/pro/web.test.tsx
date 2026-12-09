import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import { analytics } from '@/analytics';
import { PLAY_STORE_URL } from '@/config/brand';
import { setPurchasesForTests } from '@/purchases';
import { createFakePurchases } from '@/purchases/fake';
import { ErrorState } from '@/screens/errors/ErrorState';
import { StoreScreen } from '@/screens/store/StoreScreen';
import { resetEntitlementsForTests } from '@/stores/entitlements';

import { fakeSupabase, resetStores } from '../../test/utils';
import { LimitNote } from './LimitNote';
import { purchasesAvailable } from './upsell';

/**
 * The browser game (BJ-282, FR-142) offers no purchases: every place that would show a Pro note or
 * a buy button shows a calm "Ladda ner appen" instead.
 */
describe('web: no purchases, "Ladda ner appen" instead (BJ-282)', () => {
  let openURL: jest.SpyInstance;
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    fakeSupabase({
      get_entitlements: () => ({
        pro: false,
        packs: [],
        allPacks: false,
        club: false,
        clubExpiresAt: null,
      }),
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    setPurchasesForTests(null);
    resetEntitlementsForTests();
    resetStores();
  });

  const download = () => screen.getByRole('link', { name: 'Ladda ner appen' });

  it('knows purchases exist only in the apps', () => {
    expect(purchasesAvailable('web')).toBe(false);
    expect(purchasesAvailable('android')).toBe(true);
    expect(purchasesAvailable('ios')).toBe(true);
    expect(purchasesAvailable()).toBe(false);
  });

  it('LimitNote keeps the fact and links to the app instead of the Pro pitch', async () => {
    await render(<LimitNote limit="players" max={10} where={{ room: 'LOBBY' }} />);
    expect(
      screen.getByText('Rummet är fullt (10). Pro och kategoripaket finns i appen.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Med Pro/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Läs mer' })).toBeNull();
    await fireEvent.press(download());
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_URL);
  });

  it('LimitNote still says nothing during play', async () => {
    await render(<LimitNote limit="players" max={10} where={{ room: 'ANSWERING' }} />);
    expect(screen.queryByRole('link', { name: 'Ladda ner appen' })).toBeNull();
  });

  it('the store shows no prices, buy or restore buttons, only the app download', async () => {
    const fake = createFakePurchases({ products: { pro: '49,00 kr' } });
    const getProducts = jest.spyOn(fake, 'getProducts');
    setPurchasesForTests(fake);
    const track = jest.spyOn(analytics, 'track');
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    expect(screen.getByText('Köp görs i appen')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Köp/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Återställ köp' })).toBeNull();
    expect(screen.getByText('Inga annonser – aldrig.')).toBeOnTheScreen();
    expect(getProducts).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith('store_viewed', { source: 'home' });
    await fireEvent.press(screen.getByRole('button', { name: 'Ladda ner appen' }));
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_URL);
  });

  it('a full room explains the app instead of "Med Pro"', async () => {
    await render(<ErrorState code="room_full" params={{ max: 10, hostIsPro: false }} />);
    expect(screen.queryByText('Med Pro: upp till 50.')).toBeNull();
    expect(screen.getByText('Pro och kategoripaket finns i appen.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ladda ner appen' }));
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_URL);
  });
});
