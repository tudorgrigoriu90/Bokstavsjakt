import { isValidRoomCode } from '@bokstavsjakt/game-core';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { callRpc } from '../api/rpc';
import { t, type Language } from '../i18n';

/**
 * Room invite pushes from friends (FR-101, BJ-241, ADR 0010). Opt-in: the OS permission is asked
 * and the Expo push token is sent (`set_push_token`) only when the player turns "Inbjudningar från
 * vänner" on in Settings. Turning it off deletes the token on the server. Daily reminders stay
 * local notifications (ADR 0005).
 */
const CHANNEL_ID = 'invites';

export type EnableResult = 'ok' | 'denied' | 'unavailable' | 'failed';

/** The EAS project id the Expo push service needs; null in builds without one. */
export function easProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const id = extra?.eas?.projectId;
  return typeof id === 'string' && id !== '' ? id : null;
}

async function granted(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Turns invite pushes on for this device. `lang` is the app language the pushes are written in. */
export async function enableInvitePush(
  lang: Language,
  projectId: string | null = easProjectId(),
): Promise<EnableResult> {
  try {
    if (!(await granted())) return 'denied';
    if (projectId === null) return 'unavailable';
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: t('notifications.invitesChannel'),
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await callRpc('set_push_token', { token: data, lang });
    return 'ok';
  } catch {
    return 'failed';
  }
}

/** Deletes this device's token on the server. Returns false when that failed. */
export async function disableInvitePush(): Promise<boolean> {
  try {
    await callRpc('set_push_token', { token: null });
    return true;
  } catch {
    return false;
  }
}

/** The room code of a tapped invite push, or null for anything else. */
export function inviteCodeFromResponse(
  response: Notifications.NotificationResponse,
): string | null {
  const data = response.notification.request.content.data as
    { kind?: unknown; code?: unknown } | undefined;
  if (data?.kind !== 'room_invite' || typeof data.code !== 'string') return null;
  return isValidRoomCode(data.code) ? data.code : null;
}

/**
 * Opens the join flow when an invite push is tapped (also one that started the app), and the
 * friends list for a friend request push (BJ-454).
 */
export function startInvitePushListener(
  open: (code: string) => void,
  openFriends: () => void = () => undefined,
): () => void {
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const data = response.notification.request.content.data as { kind?: unknown } | undefined;
    if (data?.kind === 'friend_request') {
      openFriends();
      return;
    }
    const code = inviteCodeFromResponse(response);
    if (code) open(code);
  };
  Notifications.getLastNotificationResponseAsync().then(handle, () => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
