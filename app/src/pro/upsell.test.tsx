import { ROOM_STATES, type RoomState } from '@bokstavsjakt/game-core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { analytics } from '@/analytics';
import { resetEntitlementsForTests, useEntitlements } from '@/stores/entitlements';

import { resetStores } from '../../test/utils';
import { LimitNote } from './LimitNote';
import { canShowUpsell, UPSELL_SCREENS } from './upsell';

const IN_GAME: readonly RoomState[] = [
  'LETTER_REVEAL',
  'ANSWERING',
  'COLLECTING',
  'VALIDATING',
  'ROUND_RESULTS',
  'GAME_OVER',
];

describe('canShowUpsell (FR-124, OQ-25)', () => {
  it.each(IN_GAME)('never in the in-game state %s (incl. the podium)', (state) => {
    expect(canShowUpsell({ room: state })).toBe(false);
  });

  it('covers every room state', () => {
    expect(ROOM_STATES.filter((s) => canShowUpsell({ room: s }))).toEqual(['LOBBY']);
  });

  it.each(UPSELL_SCREENS)('allows the calm note on %s', (s) => {
    expect(canShowUpsell({ screen: s })).toBe(true);
  });

  it('allows exactly the listed screens', () => {
    expect([...UPSELL_SCREENS].sort()).toEqual(
      [
        'categoryPicker',
        'createRoom',
        'home',
        'joinError',
        'passPlay',
        'profile',
        'settings',
        'store',
      ].sort(),
    );
  });
});

describe('LimitNote', () => {
  let trackSpy: jest.SpyInstance;
  beforeEach(() => {
    trackSpy = jest.spyOn(analytics, 'track');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    resetEntitlementsForTests();
    resetStores();
  });

  it('room full: "Rummet är fullt (6). Med Pro: upp till 50." with Läs mer → store', async () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await render(<LimitNote limit="players" max={6} where={{ room: 'LOBBY' }} />);
    expect(screen.getByText('Rummet är fullt (6). Med Pro: upp till 50.')).toBeOnTheScreen();
    expect(trackSpy).toHaveBeenCalledWith('limit_hit', { limit: 'players' });
    await fireEvent.press(screen.getByRole('link', { name: 'Läs mer' }));
    expect(push).toHaveBeenCalledWith({ pathname: '/store', params: { from: 'limit' } });
  });

  it('custom categories: a gentle note, the link goes to the given handler', async () => {
    const onReadMore = jest.fn();
    await render(
      <LimitNote
        limit="custom_categories"
        max={1}
        where={{ screen: 'categoryPicker' }}
        onReadMore={onReadMore}
      />,
    );
    expect(
      screen.getByText(
        'Egna kategorier utan Pro: 1 per rum. Med Pro: obegränsat antal egna kategorier.',
      ),
    ).toBeOnTheScreen();
    expect(trackSpy).toHaveBeenCalledWith('limit_hit', { limit: 'custom_categories' });
    await fireEvent.press(screen.getByRole('link', { name: 'Läs mer' }));
    expect(onReadMore).toHaveBeenCalled();
  });

  it('saved sets and packs have their own notes', async () => {
    await render(<LimitNote limit="saved_sets" where={{ screen: 'categoryPicker' }} />);
    expect(screen.getByText('Spara egna listor med Pro.')).toBeOnTheScreen();
    await render(<LimitNote limit="pack" where={{ screen: 'categoryPicker' }} />);
    expect(screen.getByText('Den här kategorin ingår i ett kategoripaket.')).toBeOnTheScreen();
    expect(trackSpy).toHaveBeenCalledWith('limit_hit', { limit: 'pack' });
  });

  it('is never a modal and tracks limit_hit only once per mount', async () => {
    const { rerender } = await render(
      <LimitNote limit="players" max={6} where={{ room: 'LOBBY' }} />,
    );
    await rerender(<LimitNote limit="players" max={6} where={{ room: 'LOBBY' }} />);
    expect(trackSpy.mock.calls.filter(([e]) => e === 'limit_hit')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('in play it states only the fact: no Pro mention, no link', async () => {
    await render(<LimitNote limit="players" max={6} where={{ room: 'ANSWERING' }} />);
    expect(screen.getByText('Rummet är fullt (6).')).toBeOnTheScreen();
    expect(screen.queryByText(/Pro/)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('Pro players see the fact without a pitch; packs still mention the pack', async () => {
    useEntitlements.setState({ pro: true, loaded: true });
    await render(<LimitNote limit="players" max={50} where={{ screen: 'createRoom' }} />);
    expect(screen.getByText('Rummet är fullt (50).')).toBeOnTheScreen();
    expect(screen.queryByRole('link')).toBeNull();
    await render(<LimitNote limit="pack" where={{ screen: 'createRoom' }} />);
    expect(screen.getByRole('link', { name: 'Läs mer' })).toBeOnTheScreen();
  });

  it('a saved-set note in play renders nothing', async () => {
    await render(<LimitNote limit="saved_sets" where={{ room: 'GAME_OVER' }} />);
    expect(screen.queryByText(/./)).toBeNull();
  });
});
