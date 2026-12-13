import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { setPurchasesForTests } from '@/purchases';
import { createFakePurchases } from '@/purchases/fake';

import { resetStores } from '../../test/utils';
import { ProPromo } from './ProPromo';
import {
  noteLaunchRoute,
  PRO_PROMO_COOLDOWN_HOURS,
  promoDue,
  resetProPromoForTests,
  shouldShowPromoThisLaunch,
} from './proPromo';

const close = jest.fn();

beforeEach(() => {
  close.mockClear();
  setPurchasesForTests(createFakePurchases());
});
afterEach(() => {
  setPurchasesForTests(null);
  resetStores();
  resetProPromoForTests();
  jest.restoreAllMocks();
});

async function next() {
  await fireEvent.press(screen.getByRole('button', { name: 'Nästa' }));
}

describe('ProPromo carousel (BJ-470)', () => {
  it('walks through the Pro benefits, one card each, and ends on "Ta Pro – price"', async () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await render(<ProPromo visible onClose={close} />);
    expect(screen.getByRole('header', { name: 'Kubi Pro' })).toBeOnTheScreen();
    expect(screen.getByText('Rum för upp till 50')).toBeOnTheScreen();
    expect(screen.getByText(/Utan Pro: 6 spelare/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Fördel 1 av 7')).toBeOnTheScreen();
    for (const title of [
      'Skicka runt med hela gänget',
      'Obegränsat med egna kategorier',
      'Spara egna listor',
      'Statistik per kategori',
      'Säsonger för alltid',
      'Pro-märke',
    ]) {
      await next();
      expect(screen.getByText(title)).toBeOnTheScreen();
    }
    expect(screen.queryByRole('button', { name: 'Nästa' })).toBeNull();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ta Pro – 49,00 kr' }));
    expect(close).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith({ pathname: '/store', params: { from: 'promo' } });
  });

  it('closes with "Inte nu" and with ✕', async () => {
    await render(<ProPromo visible onClose={close} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Inte nu' }));
    expect(close).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Stäng' }));
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('says "Ta Pro" without a price when the store has none', async () => {
    setPurchasesForTests(createFakePurchases({ unavailable: true }));
    await render(<ProPromo visible onClose={close} />);
    for (let i = 0; i < 6; i += 1) await next();
    expect(await screen.findByRole('button', { name: 'Ta Pro' })).toBeOnTheScreen();
  });

  it('renders nothing when hidden', async () => {
    await render(<ProPromo visible={false} onClose={close} />);
    expect(screen.queryByText('Kubi Pro')).toBeNull();
  });
});

describe('when the promo may show (BJ-470)', () => {
  it('is due on every open by default; a cooldown is one constant (OQ-251)', () => {
    expect(PRO_PROMO_COOLDOWN_HOURS).toBe(0);
    expect(promoDue(null, 1000)).toBe(true);
    expect(promoDue(1000, 1000)).toBe(true);
    expect(promoDue(1000, 1000, 24)).toBe(false);
    expect(promoDue(0, 24 * 3_600_000, 24)).toBe(true);
  });

  it('only for a launch that opened on Home, once per launch', async () => {
    expect(await shouldShowPromoThisLaunch()).toBe(false);
    noteLaunchRoute('/');
    noteLaunchRoute('/join');
    expect(await shouldShowPromoThisLaunch()).toBe(true);
    expect(await shouldShowPromoThisLaunch()).toBe(false);
  });

  it('not when the app opened elsewhere (onboarding, an invite link)', async () => {
    noteLaunchRoute('/onboarding/intro');
    expect(await shouldShowPromoThisLaunch()).toBe(false);
  });

  it('not when a link or a tapped notification opened the app', async () => {
    noteLaunchRoute('/');
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValueOnce('kubi://r/ABCDEF');
    expect(await shouldShowPromoThisLaunch()).toBe(false);
    resetProPromoForTests();
    noteLaunchRoute('/');
    jest
      .mocked(Notifications.getLastNotificationResponseAsync)
      .mockResolvedValueOnce({} as Notifications.NotificationResponse);
    expect(await shouldShowPromoThisLaunch()).toBe(false);
  });
});
