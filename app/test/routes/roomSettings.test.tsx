import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import RoomSettings from '../../app/room/[id]/settings';
import { useToasts } from '../../src/components/Toast';
import { useEntitlements } from '../../src/stores/entitlements';
import { useRoom } from '../../src/stores/room';
import { useRoomDraft } from '../../src/stores/roomDraft';
import { useSession } from '../../src/stores/session';
import { ROOM_ID, stateSnapshot } from '../room';
import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../utils';

const stub = (name: string) =>
  function Stub() {
    return <Text>{name}</Text>;
  };

function lobby(hasPassword = false): RoomSnapshot {
  const base = stateSnapshot('LOBBY', { round: null });
  return { ...base, room: { ...base.room, hasPassword } };
}

async function open(snapshot: RoomSnapshot | null) {
  useEntitlements.setState({ pro: false, packs: [], allPacks: false, loaded: true });
  useSession.setState({ profile: testProfile() });
  if (snapshot) useRoom.getState().receiveSnapshot(snapshot);
  await renderRouter(
    {
      index: stub('home'),
      'room/[id]/index': stub('lobby'),
      'room/[id]/settings': RoomSettings,
      'room/create/categories': stub('categories'),
    },
    { initialUrl: `/room/${ROOM_ID}` },
  );
  await act(() => router.push(`/room/${ROOM_ID}/settings`));
}

const save = () =>
  fireEvent.press(within(screen.getByTestId('create-actions')).getByRole('button'));

afterEach(() => {
  resetStores();
  useRoomDraft.getState().reset();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
});

describe('Room settings edit (BJ-158)', () => {
  it('offers no password in a public room (BJ-383)', async () => {
    const base = lobby();
    fakeSupabase({});
    await open({ ...base, room: { ...base.room, isPublic: true } });
    await screen.findByRole('header', { name: 'Rummets inställningar' });
    expect(screen.queryByRole('switch', { name: 'Lösenord' })).toBeNull();
  });

  it('offers the password in a private room', async () => {
    fakeSupabase({});
    await open(lobby());
    await screen.findByRole('header', { name: 'Rummets inställningar' });
    expect(screen.getByRole('switch', { name: 'Lösenord' })).toBeOnTheScreen();
  });

  it('loads the room settings and saves them with update_room_settings', async () => {
    const base = lobby();
    const saved = { ...base, room: { ...base.room, stateVersion: base.room.stateVersion + 1 } };
    const fake = fakeSupabase({ update_room_settings: () => saved });
    await open(base);
    await screen.findByRole('header', { name: 'Rummets inställningar' });
    expect(screen.getByRole('button', { name: /^Kategorier \(4\)/ })).toBeOnTheScreen();
    expect(screen.getByRole('adjustable', { name: 'Max spelare, 10' })).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('create-actions')).getByRole('button').props.accessibilityLabel,
    ).toBe('Spara inställningar');
    await save();
    expect(fake.rpc).toHaveBeenCalledWith('update_room_settings', {
      p: { roomId: ROOM_ID, settings: base.room.settings },
    });
    expect(useRoom.getState().data?.snapshot.room.stateVersion).toBe(saved.room.stateVersion);
    expect(await screen.findByText('lobby')).toBeOnTheScreen();
  });

  it('keeps an existing password when the field is left empty', async () => {
    const fake = fakeSupabase({ update_room_settings: () => lobby(true) });
    await open(lobby(true));
    await screen.findByRole('header', { name: 'Rummets inställningar' });
    expect(screen.getByRole('switch', { name: 'Lösenord' })).toBeChecked();
    await save();
    expect(fake.rpc).toHaveBeenLastCalledWith('update_room_settings', {
      p: { roomId: ROOM_ID, settings: lobby().room.settings },
    });
  });

  it('removes the password when switched off, and sets a new one', async () => {
    const fake = fakeSupabase({ update_room_settings: () => lobby(true) });
    await open(lobby(true));
    await screen.findByRole('header', { name: 'Rummets inställningar' });
    await fireEvent(screen.getByRole('switch', { name: 'Lösenord' }), 'valueChange', false);
    await save();
    expect(fake.rpc).toHaveBeenLastCalledWith('update_room_settings', {
      p: { roomId: ROOM_ID, settings: lobby().room.settings, password: null },
    });
  });

  it('sends a newly typed password', async () => {
    const fake = fakeSupabase({ update_room_settings: () => lobby(true) });
    await open(lobby(false));
    await screen.findByRole('header', { name: 'Rummets inställningar' });
    await fireEvent(screen.getByRole('switch', { name: 'Lösenord' }), 'valueChange', true);
    await fireEvent.changeText(screen.getByTestId('password-field'), 'hemlis');
    await save();
    expect(fake.rpc).toHaveBeenLastCalledWith('update_room_settings', {
      p: { roomId: ROOM_ID, settings: lobby().room.settings, password: 'hemlis' },
    });
  });

  it('shows server errors and stays on the screen', async () => {
    fakeSupabase({
      update_room_settings: () => {
        throw rpcFailure('not_host');
      },
    });
    await open(lobby());
    await screen.findByRole('header', { name: 'Rummets inställningar' });
    await save();
    expect(useToasts.getState().current?.text).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Rummets inställningar' })).toBeOnTheScreen();
  });

  it('explains when the room is not loaded', async () => {
    fakeSupabase({});
    await open(null);
    expect(await screen.findByRole('header')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Rummets inställningar' })).toBeNull();
  });
});
