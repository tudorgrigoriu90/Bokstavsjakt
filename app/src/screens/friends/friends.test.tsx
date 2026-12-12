import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useConnectivity } from '@/stores/connectivity';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { FriendInvites } from './FriendInvites';
import { FriendsScreen } from './FriendsScreen';
import { InviteFriends } from './InviteFriends';

const ALVA = '00000000-0000-4000-8000-0000000000a1';
const BOSSE = '00000000-0000-4000-8000-0000000000b2';
const CILLA = '00000000-0000-4000-8000-0000000000c3';
const DANTE = '00000000-0000-4000-8000-0000000000d4';
const EBBA = '00000000-0000-4000-8000-0000000000e5';
const ROOM = '00000000-0000-4000-8000-0000000000f6';
const AT = '2026-12-10T12:00:00.000Z';
const person = (userId: string, nickname: string) => ({ userId, nickname, avatar: 'a01' });

const FRIENDS = {
  friends: [{ ...person(ALVA, 'Alva'), since: AT }],
  incoming: [{ ...person(BOSSE, 'Bosse'), createdAt: AT }],
  outgoing: [{ ...person(CILLA, 'Cilla'), createdAt: AT }],
  suggestions: [{ ...person(DANTE, 'Dante'), lastPlayedAt: AT }],
};
const INVITE = { roomId: ROOM, code: 'ABC234', ...person(EBBA, 'Ebba'), createdAt: AT };

let calls: [string, unknown][];
function serve(extra: Record<string, (p: unknown) => unknown> = {}) {
  calls = [];
  const handlers: Record<string, (p: unknown) => unknown> = {
    get_friends: () => FRIENDS,
    get_room_invites: () => ({ invites: [INVITE] }),
    send_friend_request: () => ({ status: 'pending' }),
    respond_friend_request: () => ({ ok: true }),
    remove_friend: () => ({ ok: true }),
    invite_friend: () => ({ ok: true }),
    dismiss_room_invite: () => ({ ok: true }),
    ...extra,
  };
  fakeSupabase(
    Object.fromEntries(
      Object.entries(handlers).map(([name, fn]) => [
        name,
        (p: unknown) => {
          calls.push([name, p]);
          return fn(p);
        },
      ]),
    ),
  );
}
const called = (name: string) => calls.filter(([n]) => n === name).map(([, p]) => p);

beforeEach(() => {
  serve();
  jest.spyOn(router, 'push').mockImplementation(() => undefined);
});
afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('FriendsScreen (BJ-223)', () => {
  it('shows invites, requests, friends, sent requests and co-players', async () => {
    await render(<FriendsScreen onBack={jest.fn()} onJoin={jest.fn()} />);
    expect(await screen.findByText('Ebba bjuder in dig till ABC234')).toBeOnTheScreen();
    expect(screen.getByText('Bosse')).toBeOnTheScreen();
    expect(screen.getByText('Alva')).toBeOnTheScreen();
    expect(screen.getByText('Cilla')).toBeOnTheScreen();
    expect(screen.getByText('Dante')).toBeOnTheScreen();
    expect(screen.getByText('Vänförfrågningar')).toBeOnTheScreen();
    expect(screen.getByText('Spelat med nyligen')).toBeOnTheScreen();
  });

  it('accepts and declines a request', async () => {
    await render(<FriendsScreen onBack={jest.fn()} onJoin={jest.fn()} />);
    await fireEvent.press(await screen.findByLabelText('Acceptera Bosse'));
    expect(called('respond_friend_request')).toEqual([{ userId: BOSSE, accept: true }]);
    await fireEvent.press(await screen.findByLabelText('Avböj Bosse'));
    expect(called('respond_friend_request')[1]).toEqual({ userId: BOSSE, accept: false });
    // The list is reloaded after each change.
    expect(called('get_friends').length).toBeGreaterThanOrEqual(3);
  });

  it('asks a co-player, cancels a request and removes a friend', async () => {
    await render(<FriendsScreen onBack={jest.fn()} onJoin={jest.fn()} />);
    await fireEvent.press(await screen.findByLabelText('Lägg till Dante som vän'));
    expect(called('send_friend_request')).toEqual([{ userId: DANTE }]);
    await fireEvent.press(await screen.findByLabelText('Ångra förfrågan till Cilla'));
    await fireEvent.press(await screen.findByLabelText('Ta bort Alva som vän'));
    expect(called('remove_friend')).toEqual([{ userId: CILLA }, { userId: ALVA }]);
  });

  it('joins or dismisses a room invite', async () => {
    const onJoin = jest.fn();
    await render(<FriendsScreen onBack={jest.fn()} onJoin={onJoin} />);
    await fireEvent.press(await screen.findByLabelText('Gå med i ABC234 med Ebba'));
    expect(onJoin).toHaveBeenCalledWith('ABC234');
    await fireEvent.press(screen.getByLabelText('Avböj inbjudan från Ebba'));
    expect(called('dismiss_room_invite')).toEqual([{ roomId: ROOM, userId: EBBA }]);
  });

  it('explains an empty list and shows server errors', async () => {
    serve({
      get_friends: () => ({ friends: [], incoming: [], outgoing: [], suggestions: [] }),
      get_room_invites: () => ({ invites: [] }),
    });
    await render(<FriendsScreen onBack={jest.fn()} onJoin={jest.fn()} />);
    expect(
      await screen.findByText('Spela ett rum med någon, så kan du lägga till dem här.'),
    ).toBeOnTheScreen();

    serve({
      send_friend_request: () => {
        throw rpcFailure('friend_not_allowed');
      },
    });
    await render(<FriendsScreen onBack={jest.fn()} onJoin={jest.fn()} />);
    await fireEvent.press(await screen.findByLabelText('Lägg till Dante som vän'));
    expect(await screen.findByText('Det går inte att bli vän med den spelaren.')).toBeOnTheScreen();
  });
});

describe('FriendInvites on Home (BJ-223)', () => {
  it('lists room invites from friends and opens the join flow', async () => {
    await render(<FriendInvites />);
    await fireEvent.press(await screen.findByLabelText('Gå med i ABC234 med Ebba'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/r/[code]', params: { code: 'ABC234' } });
  });

  it('shows new friend requests and opens the friends list (BJ-454)', async () => {
    await render(<FriendInvites />);
    await fireEvent.press(await screen.findByText('1 ny vänförfrågan'));
    expect(router.push).toHaveBeenCalledWith('/friends');
    serve({
      get_friends: () => ({
        ...FRIENDS,
        incoming: [...FRIENDS.incoming, { ...person(DANTE, 'Dante'), createdAt: AT }],
      }),
    });
    await render(<FriendInvites />);
    expect(await screen.findByText('2 nya vänförfrågningar')).toBeOnTheScreen();
    serve({
      get_friends: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await render(<FriendInvites />);
    expect(screen.queryByText(/vänförfrågan|vänförfrågningar/u)).toBeNull();
  });

  it('stays hidden offline, without invites or when the call fails', async () => {
    useConnectivity.setState({ online: false });
    const offline = await render(<FriendInvites />);
    expect(called('get_room_invites')).toEqual([]);
    await offline.unmount();
    useConnectivity.setState({ online: true });

    serve({ get_room_invites: () => ({ invites: [] }) });
    await render(<FriendInvites />);
    expect(screen.queryByText(/bjuder in dig/u)).toBeNull();

    serve({
      get_room_invites: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await render(<FriendInvites />);
    expect(screen.queryByText(/bjuder in dig/u)).toBeNull();
  });
});

describe('InviteFriends in the lobby (BJ-223 AC2)', () => {
  it('opens my friends and invites one to the room', async () => {
    await render(<InviteFriends roomId={ROOM} />);
    await fireEvent.press(screen.getByText('Bjud in vänner'));
    const row = await screen.findByTestId(`invite-${ALVA}`);
    await fireEvent.press(within(row).getByLabelText('Bjud in Alva'));
    expect(called('invite_friend')).toEqual([{ roomId: ROOM, userId: ALVA }]);
    expect(await within(row).findByText('Inbjuden')).toBeOnTheScreen();
  });

  it('explains when there are no friends yet and shows errors', async () => {
    serve({ get_friends: () => ({ friends: [], incoming: [], outgoing: [], suggestions: [] }) });
    await render(<InviteFriends roomId={ROOM} />);
    await fireEvent.press(screen.getByText('Bjud in vänner'));
    expect(await screen.findByText('Du har inga vänner i Kubi än.')).toBeOnTheScreen();

    serve({
      invite_friend: () => {
        throw rpcFailure('friend_not_allowed');
      },
    });
    await render(<InviteFriends roomId={ROOM} />);
    await fireEvent.press(screen.getByText('Bjud in vänner'));
    await fireEvent.press(await screen.findByLabelText('Bjud in Alva'));
    expect(await screen.findByText('Det går inte att bli vän med den spelaren.')).toBeOnTheScreen();
  });
});
