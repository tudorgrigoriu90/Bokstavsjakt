import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import { PLAY_STORE_URL } from '@/config/brand';
import * as upsell from '@/pro/upsell';
import { useConnectivity } from '@/stores/connectivity';
import { useSettings } from '@/stores/settings';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { ExtendedStatsScreen } from './ExtendedStatsScreen';

const RIVAL = '11111111-1111-4111-8111-111111111111';
const FRIEND = '22222222-2222-4222-8222-222222222222';

const EXTENDED = {
  categories: [
    { categoryId: 'djur', name: 'Djur', rounds: 4, valid: 3, rate: 0.75 },
    { categoryId: 'stad', name: 'Stad', rounds: 1, valid: 0, rate: 0 },
  ],
  rarestAnswers: [
    { text: 'Örnvråk', categoryId: 'djur', category: 'Djur', letter: 'Ö', seenCount: 1 },
    { text: 'Sala', categoryId: 'stad', category: 'Stad', letter: 'S', seenCount: 3 },
  ],
  headToHead: [
    { userId: RIVAL, nickname: 'Alva', avatar: 'a02', games: 5, wins: 3, losses: 1, draws: 1 },
    { userId: FRIEND, nickname: 'Bo', avatar: 'zz', games: 1, wins: 0, losses: 1, draws: 0 },
  ],
};
const EMPTY = { categories: [], rarestAnswers: [], headToHead: [] };

let calls: number;
function serve(result: () => unknown) {
  calls = 0;
  fakeSupabase({
    get_extended_stats: () => {
      calls += 1;
      return result();
    },
  });
}

function renderScreen() {
  const onBack = jest.fn();
  const onOpenStore = jest.fn();
  const done = render(<ExtendedStatsScreen onBack={onBack} onOpenStore={onOpenStore} />);
  return { onBack, onOpenStore, done };
}

beforeEach(() => serve(() => EXTENDED));
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

describe('ExtendedStatsScreen (BJ-272, FR-131)', () => {
  it('shows per-category success rates from get_extended_stats', async () => {
    await renderScreen().done;
    expect(await screen.findByLabelText('Djur: 75 % godkända, 3 av 4 omgångar')).toBeOnTheScreen();
    expect(screen.getByLabelText('Stad: 0 % godkända, 0 av 1 omgång')).toBeOnTheScreen();
    expect(screen.getByText('Per kategori')).toBeOnTheScreen();
    expect(calls).toBe(1);
  });

  it('shows the rarest own answers with how often anyone gave them', async () => {
    await renderScreen().done;
    expect(
      await screen.findByLabelText('Örnvråk, Djur på Ö, givet 1 gång av alla spelare'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Sala, Stad på S, givet 3 gånger av alla spelare'),
    ).toBeOnTheScreen();
  });

  it('shows head-to-head against frequent co-players', async () => {
    await renderScreen().done;
    expect(
      await screen.findByLabelText('Mot Alva: 5 matcher, 3 vinster, 1 förluster, 1 oavgjorda'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Mot Bo: 1 match, 0 vinster, 1 förluster, 0 oavgjorda'),
    ).toBeOnTheScreen();
  });

  it('has an empty state before any game', async () => {
    serve(() => EMPTY);
    await renderScreen().done;
    expect(await screen.findByText('Spela några matcher så fyller vi på här!')).toBeOnTheScreen();
    expect(screen.queryByText('Per kategori')).toBeNull();
  });

  it('says so when one section is empty', async () => {
    serve(() => ({ ...EXTENDED, rarestAnswers: [], headToHead: [] }));
    await renderScreen().done;
    expect(await screen.findByText('Per kategori')).toBeOnTheScreen();
    expect(screen.getAllByText('Inget här än.')).toHaveLength(2);
  });

  it('without Pro: a calm teaser with a link to the store, no stats', async () => {
    serve(() => {
      throw rpcFailure('pro_required');
    });
    const { onOpenStore, done } = renderScreen();
    await done;
    expect(await screen.findByText('Utökad statistik ingår i Kubi Pro.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Med Pro får du statistik per kategori, dina ovanligaste svar och hur det går mot dem du spelar mest med.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Försök igen' })).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Läs mer' }));
    expect(onOpenStore).toHaveBeenCalled();
  });

  it('in the browser the teaser links to the app instead of the store', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    serve(() => {
      throw rpcFailure('pro_required');
    });
    const { onOpenStore, done } = renderScreen();
    await done;
    expect(await screen.findByText('Pro och kategoripaket finns i appen.')).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Läs mer' })).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Ladda ner appen' }));
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_URL);
    expect(onOpenStore).not.toHaveBeenCalled();
  });

  it('follows canShowUpsell: only the fact where a Pro note is not allowed', async () => {
    jest.spyOn(upsell, 'canShowUpsell').mockReturnValue(false);
    serve(() => {
      throw rpcFailure('pro_required');
    });
    await renderScreen().done;
    expect(await screen.findByText('Utökad statistik ingår i Kubi Pro.')).toBeOnTheScreen();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('other errors have a retry', async () => {
    let fail = true;
    serve(() => {
      if (fail) throw rpcFailure('rate_limited');
      return EXTENDED;
    });
    await renderScreen().done;
    expect(
      await screen.findByText('Lugn i stormen! Vänta en stund och försök igen.'),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByLabelText('Djur: 75 % godkända, 3 av 4 omgångar')).toBeOnTheScreen();
  });

  it('offline: says so and fetches when the connection comes back', async () => {
    useConnectivity.setState({ online: false });
    await renderScreen().done;
    expect(screen.getByText('Ingen anslutning. Vi försöker igen…')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Försök igen' })).toBeNull();
    expect(calls).toBe(0);
    await act(() => useConnectivity.setState({ online: true }));
    expect(await screen.findByLabelText('Djur: 75 % godkända, 3 av 4 omgångar')).toBeOnTheScreen();
    expect(calls).toBe(1);
  });

  it('shows a spinner while loading and goes back', async () => {
    serve(() => new Promise(() => undefined));
    const { onBack, done } = renderScreen();
    await done;
    expect(screen.getByLabelText('Laddar…')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('uses English in English', async () => {
    useSettings.setState({ language: 'en' });
    await renderScreen().done;
    expect(await screen.findByLabelText('Djur: 75% valid, 3 of 4 rounds')).toBeOnTheScreen();
    expect(screen.getByText('Extended statistics')).toBeOnTheScreen();
  });
});
