import { ProfileSettingsSchema, type RpcRequest } from '@bokstavsjakt/protocol';

import { updateProfile } from '../api/profile';
import { toGameLanguage } from '../countries';
import { toLanguage } from '../i18n/languages';
import { useSession } from './session';
import { useSettings, type SettingsData } from './settings';

/** The server copy of the settings (`profiles.settings`, protocol `ProfileSettings`). */
export type ServerSettings = NonNullable<RpcRequest<'update_profile'>['settings']>;

/**
 * Keeps `profiles.settings` (server) in step with the device settings (FR-110, BJ-250).
 *
 * - Synced: UI language, game country, friends leaderboard opt-in, sound, music, haptics, analytics consent, chat default and the reminder
 *   time (`null` while the reminder is off). Theme and reduce motion stay device-local; so does
 *   turning the reminder on, because the OS permission is per device (FR-100).
 * - When the session becomes ready: a stored server copy (e.g. after a reinstall) is applied
 *   locally; otherwise the local settings are uploaded.
 * - Every later change is uploaded via `update_profile`, debounced. Failures are silent and
 *   retried with the next change or the next app start: settings always work locally.
 * - BJ-384 (GDPR): a local change not yet uploaded (`unsyncedChanges`) wins over the server copy
 *   at the next start, and the server copy never raises analytics consent from off or unanswered
 *   to on.
 * - Stored server JSON is validated field by field; malformed fields are ignored.
 */
export function toServerSettings(s: SettingsData): ServerSettings {
  const out: ServerSettings = {
    uiLanguage: s.language,
    gameLanguage: s.gameLanguage,
    sound: s.sound,
    music: s.music,
    haptics: s.haptics,
    chatDefault: s.chatDefault,
    reminderTime: s.reminderEnabled ? s.reminderTime : null,
    friendsLeaderboard: s.friendsLeaderboard,
  };
  if (s.analyticsConsent !== null) out.analyticsConsent = s.analyticsConsent;
  return out;
}

/** The valid subset of a stored `profiles.settings` object, as local settings. */
export function settingsFromServer(raw: Record<string, unknown>): Partial<SettingsData> {
  const shape = ProfileSettingsSchema.shape;
  const valid: Record<string, unknown> = {};
  for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
    if (raw[key] === undefined) continue;
    const parsed = shape[key].safeParse(raw[key]);
    if (parsed.success) valid[key] = parsed.data;
  }
  const v = valid as ServerSettings;
  const out: Partial<SettingsData> = {};
  // A language or country added after this build is ignored (protocol 22, BJ-425).
  const language = toLanguage(v.uiLanguage);
  if (language) out.language = language;
  const gameLanguage = toGameLanguage(v.gameLanguage);
  if (gameLanguage) out.gameLanguage = gameLanguage;
  if (v.sound !== undefined) out.sound = v.sound;
  if (v.music !== undefined) out.music = v.music;
  if (v.haptics !== undefined) out.haptics = v.haptics;
  if (v.analyticsConsent !== undefined) out.analyticsConsent = v.analyticsConsent;
  if (v.chatDefault) out.chatDefault = v.chatDefault;
  if (v.friendsLeaderboard !== undefined) out.friendsLeaderboard = v.friendsLeaderboard;
  if (v.reminderTime) out.reminderTime = v.reminderTime;
  return out;
}

export interface SettingsSyncOptions {
  push?: (settings: ServerSettings) => Promise<unknown>;
  debounceMs?: number;
}

/** Starts syncing; returns a stop function. Call once from the root layout. */
export function startSettingsSync({
  push = (settings) => updateProfile({ settings }),
  debounceMs = 800,
}: SettingsSyncOptions = {}): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let applyingServer = false;
  /** Bumped on every local change, so an upload only clears the flag if nothing changed since. */
  let changes = 0;

  const upload = () => {
    if (useSession.getState().status !== 'ready') return;
    const sent = changes;
    push(toServerSettings(useSettings.getState()))
      .then(() => {
        if (sent === changes && useSettings.getState().unsyncedChanges) {
          useSettings.setState({ unsyncedChanges: false });
        }
      })
      .catch(() => undefined);
  };
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      upload();
    }, debounceMs);
  };

  const onReady = () => {
    const server = useSession.getState().profile?.settings ?? {};
    const fromServer = settingsFromServer(server);
    const local = useSettings.getState();
    if (fromServer.analyticsConsent === true && local.analyticsConsent !== true) {
      delete fromServer.analyticsConsent;
    }
    if (local.unsyncedChanges) {
      upload();
    } else if (Object.keys(fromServer).length > 0) {
      applyingServer = true;
      useSettings.getState().update(fromServer);
      applyingServer = false;
    } else {
      upload();
    }
  };

  if (useSession.getState().status === 'ready') onReady();
  const unsubSession = useSession.subscribe((state, prev) => {
    if (state.status === 'ready' && prev.status !== 'ready') onReady();
  });
  const unsubSettings = useSettings.subscribe((state, prev) => {
    if (applyingServer) return;
    const changed = (Object.keys(prev) as (keyof typeof prev)[]).some(
      (key) => key !== 'unsyncedChanges' && state[key] !== prev[key],
    );
    if (!changed) return;
    changes += 1;
    if (!state.unsyncedChanges) useSettings.setState({ unsyncedChanges: true });
    schedule();
  });

  return () => {
    if (timer) clearTimeout(timer);
    unsubSession();
    unsubSettings();
  };
}
