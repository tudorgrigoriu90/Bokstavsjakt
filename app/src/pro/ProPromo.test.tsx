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

/** Lays the cards out 300 wide and swipes to a card (0-based). */
async function swipeTo(card: number) {
  const list = screen.getByTestId('promo-cards');
  await fireEvent(list, 'layout', { nativeEvent: { layout: { width: 300, height: 400 } } });
  const step = Number(list.props.snapToInterval);
  await fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: card * step, y: 0 } } });
}

describe('ProPromo flash cards (BJ-470, BJ-474)', () => {
  it('shows every Pro benefit as a card to swipe through, with no Next button', async () => {
    await render(<ProPromo visible onClose={close} />);
    expect(screen.getByRole('header', { name: 'Kubi Pro' })).toBeOnTheScreen();
    for (const title of [
      'Rum för upp till 50',
      'Skicka runt med hela gänget',
      'Obegränsat med egna kategorier',
      'Spara egna listor',
      'Statistik per kategori',
      'Säsonger för alltid',
      'Pro-märke',
    ]) {
      expect(screen.getByText(title)).toBeOnTheScreen();
    }
    expect(screen.getByText(/Utan Pro: 6 spelare/)).toBeOnTheScreen();
    expect(screen.getByText('Svep för att se mer')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fördel 1 av 7')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Nästa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stäng' })).toBeNull();
  });

  it('a swipe moves the dots; the screen-reader control steps the cards too', async () => {
    await render(<ProPromo visible onClose={close} />);
    await swipeTo(2);
    expect(screen.getByLabelText('Fördel 3 av 7')).toBeOnTheScreen();
    const dots = screen.getByLabelText('Fördel 3 av 7');
    await fireEvent(dots, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByLabelText('Fördel 4 av 7')).toBeOnTheScreen();
    await fireEvent(screen.getByLabelText('Fördel 4 av 7'), 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    });
    expect(screen.getByLabelText('Fördel 3 av 7')).toBeOnTheScreen();
    await swipeTo(99);
    expect(screen.getByLabelText('Fördel 7 av 7')).toBeOnTheScreen();
  });

  it('"Jag vill ha Pro – price" is the one button, on every card, and opens the store', async () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await render(<ProPromo visible onClose={close} />);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Jag vill ha Pro – 49,00 kr' }),
    );
    expect(close).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith({ pathname: '/store', params: { from: 'promo' } });
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('closes with "Inte nu"', async () => {
    await render(<ProPromo visible onClose={close} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Inte nu' }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('says "Jag vill ha Pro" without a price when the store has none', async () => {
    setPurchasesForTests(createFakePurchases({ unavailable: true }));
    await render(<ProPromo visible onClose={close} />);
    expect(await screen.findByRole('button', { name: 'Jag vill ha Pro' })).toBeOnTheScreen();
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
