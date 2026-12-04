import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import CreateRoom from '../../app/room/create/index';
import Categories from '../../app/room/create/categories';
import { useEntitlements } from '../../src/stores/entitlements';
import { useRoomDraft } from '../../src/stores/roomDraft';
import { useSession } from '../../src/stores/session';
import { resetStores, testProfile } from '../utils';

const routes = { 'room/create/index': CreateRoom, 'room/create/categories': Categories };

afterEach(() => {
  resetStores();
  useRoomDraft.getState().reset();
});

describe('/room/create/categories (BJ-201)', () => {
  beforeEach(() => {
    useEntitlements.setState({ pro: false, packs: [], allPacks: false, loaded: true });
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
  });

  it('returns to Create room with the new selection on Klar', async () => {
    await renderRouter(routes, { initialUrl: '/room/create' });
    await fireEvent.press(await screen.findByRole('button', { name: /^Kategorier \(8\)/ }));
    expect(screen).toHavePathname('/room/create/categories');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Färg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Klar (9)' }));
    expect(screen).toHavePathname('/room/create');
    expect(await screen.findByRole('button', { name: /^Kategorier \(9\)/ })).toBeOnTheScreen();
  });

  it('keeps the old selection on back', async () => {
    await renderRouter(routes, { initialUrl: '/room/create' });
    await fireEvent.press(await screen.findByRole('button', { name: /^Kategorier \(8\)/ }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Stad' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/room/create');
    expect(await screen.findByRole('button', { name: /^Kategorier \(8\)/ })).toBeOnTheScreen();
  });
});
