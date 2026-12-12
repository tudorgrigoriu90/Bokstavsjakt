import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { fakeSupabase, resetStores } from '../../test/utils';
import {
  disableInvitePush,
  enableInvitePush,
  inviteCodeFromResponse,
  startInvitePushListener,
} from './invitePush';

const N = jest.mocked(Notifications);
const TOKEN = 'ExponentPushToken[abcdefghij0123456789]';
const response = (data: unknown) =>
  ({
    notification: { request: { content: { data } } },
  }) as unknown as Notifications.NotificationResponse;

let calls: unknown[];
beforeEach(() => {
  calls = [];
  fakeSupabase({
    set_push_token: (p) => {
      calls.push(p);
      return { ok: true };
    },
  });
});
afterEach(() => {
  resetStores();
  jest.clearAllMocks();
});

describe('enableInvitePush (BJ-241)', () => {
  it('asks for permission, then stores the Expo token with the app language', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: true } as never);
    expect(await enableInvitePush('ro', 'proj-1')).toBe('ok');
    expect(N.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'proj-1' });
    expect(calls).toEqual([{ token: TOKEN, lang: 'ro' }]);
  });

  it('creates the Android channel for invites', async () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      expect(await enableInvitePush('sv', 'proj-1')).toBe('ok');
      expect(N.setNotificationChannelAsync).toHaveBeenCalledWith(
        'invites',
        expect.objectContaining({ name: 'Inbjudningar från vänner' }),
      );
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    }
  });

  it('stores nothing without permission, without a project id or when a step fails', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
    expect(await enableInvitePush('sv', 'proj-1')).toBe('denied');
    expect(await enableInvitePush('sv', null)).toBe('unavailable');
    N.getExpoPushTokenAsync.mockRejectedValueOnce(new Error('no FCM'));
    expect(await enableInvitePush('sv', 'proj-1')).toBe('failed');
    expect(calls).toEqual([]);
  });
});

describe('disableInvitePush', () => {
  it('deletes the token on the server', async () => {
    expect(await disableInvitePush()).toBe(true);
    expect(calls).toEqual([{ token: null }]);
  });

  it('reports a failure so the switch stays on', async () => {
    fakeSupabase({});
    expect(await disableInvitePush()).toBe(false);
  });
});

describe('opening an invite push', () => {
  it('reads the room code from the notification', () => {
    expect(inviteCodeFromResponse(response({ kind: 'room_invite', code: 'ABC234' }))).toBe(
      'ABC234',
    );
    expect(inviteCodeFromResponse(response({ kind: 'room_invite', code: 'nope' }))).toBeNull();
    expect(inviteCodeFromResponse(response({ kind: 'daily' }))).toBeNull();
    expect(inviteCodeFromResponse(response(undefined))).toBeNull();
  });

  it('opens the join flow on a tap, also when the tap started the app', async () => {
    const open = jest.fn();
    N.getLastNotificationResponseAsync.mockResolvedValueOnce(
      response({ kind: 'room_invite', code: 'XYZ789' }),
    );
    const remove = jest.fn();
    N.addNotificationResponseReceivedListener.mockReturnValueOnce({ remove } as never);
    const stop = startInvitePushListener(open);
    await Promise.resolve();
    await Promise.resolve();
    expect(open).toHaveBeenCalledWith('XYZ789');
    const listener = N.addNotificationResponseReceivedListener.mock.calls[0]?.[0] as (
      r: Notifications.NotificationResponse,
    ) => void;
    listener(response({ kind: 'room_invite', code: 'ABC234' }));
    listener(response({ kind: 'other' }));
    expect(open.mock.calls).toEqual([['XYZ789'], ['ABC234']]);
    stop();
    expect(remove).toHaveBeenCalled();
    // BJ-454: a friend request push opens the friends list.
    const friends = jest.fn();
    startInvitePushListener(open, friends);
    const next = N.addNotificationResponseReceivedListener.mock.calls.at(-1)?.[0] as (
      r: Notifications.NotificationResponse,
    ) => void;
    next(response({ kind: 'friend_request' }));
    expect(friends).toHaveBeenCalledTimes(1);
    expect(open.mock.calls).toHaveLength(2);
  });

  it('ignores a failing cold-start lookup', async () => {
    const open = jest.fn();
    N.getLastNotificationResponseAsync.mockRejectedValueOnce(new Error('web'));
    startInvitePushListener(open)();
    await Promise.resolve();
    expect(open).not.toHaveBeenCalled();
  });
});
