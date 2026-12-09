import { getPacks, labelIn } from '@bokstavsjakt/content';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { analytics } from '@/analytics';
import { useToasts } from '@/components/Toast';
import { setPurchasesForTests } from '@/purchases';
import { createFakePurchases, type FakePurchases } from '@/purchases/fake';
import {
  ENTITLEMENT_POLL,
  resetEntitlementsForTests,
  useEntitlements,
} from '@/stores/entitlements';
import { useSettings } from '@/stores/settings';

import { fakeSupabase, resetStores } from '../../../test/utils';
import { StoreScreen } from './StoreScreen';

const pack = getPacks('sv')[0];
if (!pack) throw new Error('content has no packs');

let fake: FakePurchases;
let owned = {
  pro: false,
  packs: [] as string[],
  allPacks: false,
  club: false,
  clubExpiresAt: null,
};
let trackSpy: jest.SpyInstance;
const POLL = { ...ENTITLEMENT_POLL };

beforeEach(() => {
  owned = { pro: false, packs: [], allPacks: false, club: false, clubExpiresAt: null };
  fake = createFakePurchases({
    products: { pro: '49,00 kr', all_packs: '79,00 kr', [pack.productId]: '19,00 kr' },
  });
  setPurchasesForTests(fake);
  fakeSupabase({ get_entitlements: () => owned });
  trackSpy = jest.spyOn(analytics, 'track');
  Object.assign(ENTITLEMENT_POLL, { intervalMs: 1, timeoutMs: 20 });
});
afterEach(() => {
  trackSpy.mockRestore();
  setPurchasesForTests(null);
  resetEntitlementsForTests();
  resetStores();
  useToasts.setState({ current: null });
  Object.assign(ENTITLEMENT_POLL, POLL);
});

const toast = () => useToasts.getState().current;

describe('StoreScreen', () => {
  it('lists Pro, packs and Alla paket with prices from the store', async () => {
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    expect(await screen.findByRole('button', { name: 'Köp Pro för 49,00 kr' })).toBeOnTheScreen();
    expect(screen.getByText('49,00 kr')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: `Köp ${labelIn(pack.name, 'sv')} för 19,00 kr` }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Köp Alla paket för 79,00 kr' })).toBeOnTheScreen();
    expect(screen.getByText('Priser inklusive moms.')).toBeOnTheScreen();
    expect(screen.getByText('Inga annonser – aldrig.')).toBeOnTheScreen();
    expect(trackSpy).toHaveBeenCalledWith('store_viewed', { source: 'home' });
  });

  it('offers Pro only when the game country has no packs (BJ-358)', async () => {
    useSettings.setState({ gameLanguage: 'ro', language: 'ro' });
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    expect(await screen.findByText('49,00 kr')).toBeOnTheScreen();
    expect(screen.queryByText(labelIn(pack.name, 'sv'))).toBeNull();
    expect(screen.queryByText('Toate pachetele')).toBeNull();
    expect(
      screen.getByText(
        'Pachetele de categorii nu sunt încă disponibile pentru această țară. Pro funcționează în toate țările.',
      ),
    ).toBeOnTheScreen();
  });

  it('describes each pack and keeps owned packs without a buy button (BJ-205)', async () => {
    owned = { pro: true, packs: [], allPacks: false, club: false, clubExpiresAt: null };
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    expect(await screen.findByText(labelIn(pack.description, 'sv'))).toBeOnTheScreen();
    // Pro alone does not unlock packs (§8.2): the pack can still be bought.
    expect(
      screen.getByRole('button', { name: `Köp ${labelIn(pack.name, 'sv')} för 19,00 kr` }),
    ).toBeOnTheScreen();
  });

  it('hides packs the store does not sell and disables buying until prices load', async () => {
    let resolve: (v: { id: string; priceString: string }[]) => void = () => undefined;
    fake.getProducts = () => new Promise((r) => (resolve = r));
    await render(<StoreScreen source="settings" onBack={jest.fn()} />);
    expect(screen.getByLabelText('Hämtar pris…')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Köp Pro' })).toBeDisabled();
    expect(screen.queryByText('Kategoripaket')).toBeNull();
    resolve([{ id: 'pro', priceString: '€4.99' }]);
    expect(await screen.findByRole('button', { name: 'Köp Pro för €4.99' })).toBeEnabled();
    expect(screen.queryByRole('header', { name: 'Kategoripaket' })).toBeNull();
  });

  it('buys Pro, refreshes entitlements and thanks the player', async () => {
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    owned = { pro: true, packs: [], allPacks: false, club: false, clubExpiresAt: null };
    await fireEvent.press(await screen.findByRole('button', { name: 'Köp Pro för 49,00 kr' }));
    expect(fake.purchased).toEqual(['pro']);
    expect(trackSpy).toHaveBeenCalledWith('purchase_completed', { product: 'pro' });
    expect(toast()).toMatchObject({ text: 'Tack! Köpet är upplåst.', tone: 'success' });
    expect(screen.getByText(/Du har Pro\. Tack för stödet!/)).toBeOnTheScreen();
    expect(useEntitlements.getState().pro).toBe(true);
  });

  it('polls until the webhook grants the purchase', async () => {
    ENTITLEMENT_POLL.timeoutMs = 10_000; // granted on the 4th read, whatever the machine load
    let calls = 0;
    fakeSupabase({
      get_entitlements: () => ({ ...owned, allPacks: ++calls >= 4 }),
    });
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Köp Alla paket för 79,00 kr' }),
    );
    expect(trackSpy).toHaveBeenCalledWith('purchase_completed', { product: 'pack' });
    await waitFor(() => expect(toast()?.text).toBe('Tack! Köpet är upplåst.'));
    expect(calls).toBe(4);
    expect(screen.getByLabelText('Alla paket, ägs')).toBeOnTheScreen();
    expect(screen.queryByText('Köpet behandlas…')).toBeNull();
  });

  it('shows a pending note when the webhook is slower than 30 s', async () => {
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Köp Pro för 49,00 kr' }));
    expect(
      await screen.findByText(
        'Köpet tar längre tid än vanligt. Det låses upp av sig självt – annars kan du trycka på Återställ köp.',
      ),
    ).toBeOnTheScreen();
    await waitFor(() => expect(toast()?.text).toBe('Köpet behandlas…'));
  });

  it('marks a bought pack as owned', async () => {
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    owned = { pro: false, packs: [pack.id], allPacks: false, club: false, clubExpiresAt: null };
    await fireEvent.press(
      await screen.findByRole('button', { name: `Köp ${labelIn(pack.name, 'sv')} för 19,00 kr` }),
    );
    expect(toast()?.text).toBe('Tack! Köpet är upplåst.');
    expect(screen.getByLabelText(`${labelIn(pack.name, 'sv')}, ägs`)).toBeOnTheScreen();
  });

  it.each([
    ['cancelled', 'Köpet avbröts.', 'info'],
    ['pending', 'Betalningen väntar på godkännande. Vi låser upp när den är klar.', 'info'],
    ['failed', 'Köpet gick inte igenom. Ingen avgift drogs.', 'error'],
    ['unavailable', 'Butiken går inte att nå just nu.', 'error'],
  ] as const)('handles a %s purchase calmly', async (outcome, text, tone) => {
    fake.options.outcome = outcome;
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Köp Pro för 49,00 kr' }));
    expect(toast()).toMatchObject({ text, tone });
    expect(trackSpy).not.toHaveBeenCalledWith('purchase_completed', expect.anything());
  });

  it('shows billing unavailable with retry; restore stays visible', async () => {
    fake.options.unavailable = true;
    await render(<StoreScreen source="limit" onBack={jest.fn()} />);
    expect(await screen.findByText('Butiken går inte att nå just nu.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Återställ köp' })).toBeOnTheScreen();
    fake.options.unavailable = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByRole('button', { name: 'Köp Pro för 49,00 kr' })).toBeOnTheScreen();
  });

  it('restores purchases and refreshes get_entitlements', async () => {
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Återställ köp' }));
    expect(toast()?.text).toBe('Vi hittade inga köp att återställa.');
    fake.options.restoreFinds = true;
    owned = { pro: true, packs: [], allPacks: true, club: false, clubExpiresAt: null };
    await fireEvent.press(screen.getByRole('button', { name: 'Återställ köp' }));
    expect(toast()).toMatchObject({ text: 'Köpen är återställda.', tone: 'success' });
    expect(useEntitlements.getState()).toMatchObject({ pro: true, allPacks: true });
    expect(screen.getByLabelText('Alla paket, ägs')).toBeOnTheScreen();
  });

  it('reports a failing restore', async () => {
    fake.restore = () => Promise.reject(new Error('offline'));
    const onBack = jest.fn();
    await render(<StoreScreen source="home" onBack={onBack} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Återställ köp' }));
    expect(toast()?.tone).toBe('error');
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('keeps the last entitlements when get_entitlements fails', async () => {
    useEntitlements.setState({ pro: true, loaded: true });
    fakeSupabase({});
    await render(<StoreScreen source="home" onBack={jest.fn()} />);
    expect(await screen.findByText(/Du har Pro\. Tack för stödet!/)).toBeOnTheScreen();
    expect(await useEntitlements.getState().refresh()).toBeNull();
  });
});
