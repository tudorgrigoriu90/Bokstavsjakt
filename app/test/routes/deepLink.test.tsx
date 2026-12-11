import { router } from 'expo-router';
import { Text } from 'react-native';
import { act, renderRouter, screen } from 'expo-router/testing-library';

import Home from '../../app/index';
import InviteRoute from '../../app/r/[code]';
import { redirectSystemPath } from '../../app/+native-intent';
import { analytics } from '../../src/analytics';
import { useToasts } from '../../src/components/Toast';
import { usePendingInvite } from '../../src/stores/pendingInvite';
import { useRoom } from '../../src/stores/room';
import { ROOM_ID, stateSnapshot } from '../room';
import { completeOnboarding, fakeSupabase, resetStores, rpcFailure } from '../utils';

const LOBBY = stateSnapshot('LOBBY', { round: null });

const stub = (name: string) =>
  function Stub() {
    return <Text>{name}</Text>;
  };

const routes = (index = stub('home')) => ({
  index,
  'r/[code]': InviteRoute,
  'room/[id]/index': stub('room'),
  'onboarding/language': stub('onboarding'),
});

let trackSpy: jest.SpyInstance;

beforeEach(() => {
  trackSpy = jest.spyOn(analytics, 'track');
});

afterEach(() => {
  trackSpy.mockRestore();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
  resetStores();
});

describe('redirectSystemPath (BJ-141)', () => {
  it.each([
    ['kubi://r/ABC234', '/r/ABC234'],
    ['bokstavsjakt://r/ABC234', '/r/ABC234'],
    ['bokstavsjakt://r/abc234', '/r/ABC234'],
    ['https://kubi.nytta-ai.se/r/ABC234', '/r/ABC234'],
    ['https://tudorgrigoriu90.github.io/Bokstavsjakt/r/ABC234', '/r/ABC234'],
    ['/Bokstavsjakt/r/ABC234/', '/r/ABC234'],
    ['https://tudorgrigoriu90.github.io/Bokstavsjakt/r/?code=ABC234', '/r/ABC234'],
    ['/r/ABC234', '/r/ABC234'],
    ['bokstavsjakt://r/NOPE', '/r/NOPE'],
    ['/settings', '/settings'],
    ['bokstavsjakt://daily', 'bokstavsjakt://daily'],
  ])('%s → %s', (path, expected) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(expected);
  });
});

describe('Invite deep links (BJ-141)', () => {
  it('cold start: an invite link joins the room with the code and tracks source link', async () => {
    completeOnboarding();
    const { rpc } = fakeSupabase({ join_room: () => LOBBY });
    await renderRouter(routes(), { initialUrl: '/r/ABC234' });
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(rpc).toHaveBeenCalledWith('join_room', { p: { code: 'ABC234' } });
    expect(screen).toHavePathname(`/room/${ROOM_ID}`);
    expect(trackSpy).toHaveBeenCalledWith('room_joined', { source: 'link' });
  });

  it('warm start: a link opened while the app runs joins too', async () => {
    completeOnboarding();
    const { rpc } = fakeSupabase({ join_room: () => LOBBY });
    await renderRouter(routes(), { initialUrl: '/' });
    await screen.findByText('home');
    await act(() =>
      router.push(redirectSystemPath({ path: 'bokstavsjakt://r/abc234', initial: false }) as '/'),
    );
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(rpc).toHaveBeenCalledWith('join_room', { p: { code: 'ABC234' } });
  });

  it('the browser game: /?code=<CODE> from the Pages invite page joins the room (BJ-282)', async () => {
    completeOnboarding();
    const { rpc } = fakeSupabase({ join_room: () => LOBBY });
    await renderRouter(routes(Home), { initialUrl: '/?code=abc234' });
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(rpc).toHaveBeenCalledWith('join_room', { p: { code: 'ABC234' } });
    expect(trackSpy).toHaveBeenCalledWith('room_joined', { source: 'link' });
  });

  it('the browser game: ?code= before onboarding waits for it; a bad ?code is ignored', async () => {
    const { rpc } = fakeSupabase({ join_room: () => LOBBY });
    await renderRouter(routes(Home), { initialUrl: '/?code=ABC234' });
    expect(await screen.findByText('onboarding')).toBeOnTheScreen();
    expect(usePendingInvite.getState().code).toBe('ABC234');
    expect(rpc).not.toHaveBeenCalled();
    await act(() => screen.unmount());

    usePendingInvite.setState({ code: null });
    completeOnboarding();
    await renderRouter(routes(Home), { initialUrl: '/?code=NOPE' });
    expect(await screen.findByRole('header', { name: 'Kubi' })).toBeOnTheScreen();
    // Home only checks for invites from friends (BJ-223); no room is joined.
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain('join_room');
  });

  it('shows the room-not-found state for an invalid code without calling the server', async () => {
    completeOnboarding();
    const { rpc } = fakeSupabase({ join_room: () => LOBBY });
    await renderRouter(routes(), { initialUrl: '/r/NOPE' });
    expect(
      await screen.findByRole('header', { name: 'Inget rum med den koden' }),
    ).toBeOnTheScreen();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('shows the closed-room state', async () => {
    completeOnboarding();
    fakeSupabase({
      join_room: () => {
        throw rpcFailure('room_closed');
      },
    });
    await renderRouter(routes(), { initialUrl: '/r/ABC234' });
    expect(await screen.findByRole('header', { name: 'Rummet är stängt' })).toBeOnTheScreen();
  });

  it('runs onboarding first, then continues to the join flow', async () => {
    const { rpc } = fakeSupabase({ join_room: () => LOBBY });
    await renderRouter(routes(Home), { initialUrl: '/r/ABC234' });
    expect(await screen.findByText('onboarding')).toBeOnTheScreen();
    expect(rpc).not.toHaveBeenCalled();
    expect(usePendingInvite.getState().code).toBe('ABC234');
    // The last onboarding step ends with router.replace('/').
    completeOnboarding();
    await act(() => router.replace('/'));
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(rpc).toHaveBeenCalledWith('join_room', { p: { code: 'ABC234' } });
    expect(usePendingInvite.getState().code).toBeNull();
  });
});
