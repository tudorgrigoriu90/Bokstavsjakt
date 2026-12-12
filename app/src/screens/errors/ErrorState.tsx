import { router } from 'expo-router';

import { Ornament } from '../../components/Ornament';
import { StateScreen, type StateAction } from '../../components/StateScreen';
import { getAppInfo } from '../../config/appInfo';
import { PLAY_STORE_URL } from '../../config/brand';
import { localeOf, useLanguage, useT } from '../../i18n';
import { useSettings, type Language } from '../../stores/settings';
import { timeZoneOf } from '../../lib/time';
import { openExternal } from '../../lib/openExternal';
import { openAppDownload } from '../../pro/DownloadApp';
import { purchasesAvailable } from '../../pro/upsell';

/** The full-screen states of docs/design/19 (BJ-332). */
export type StateKind =
  | 'offline'
  | 'roomFull'
  | 'roomClosed'
  | 'roomNotFound'
  | 'wrongPassword'
  | 'kicked'
  | 'blocked'
  | 'banned'
  | 'versionTooOld'
  | 'unknownCountry'
  | 'unknown';

const KIND_BY_CODE: Readonly<Record<string, StateKind>> = {
  network: 'offline',
  room_full: 'roomFull',
  room_closed: 'roomClosed',
  room_not_found: 'roomNotFound',
  wrong_password: 'wrongPassword',
  kicked: 'kicked',
  blocked: 'blocked',
  banned: 'banned',
  update_required: 'versionTooOld',
  // Client code: a room of a country added after this build (protocol 22, BJ-425).
  unknown_country: 'unknownCountry',
};

/** Maps an API error code (docs/API.md §5 + client codes) to its state; unmapped → `unknown`. */
export function stateKindFor(code: string): StateKind {
  return KIND_BY_CODE[code] ?? 'unknown';
}

/** The free room size; the Pro note only makes sense for a room full at this limit (FR-124). */
const FREE_MAX_PLAYERS = 10;

export interface ErrorStateParams {
  /** room_full: the room's capacity. */
  max?: number;
  /** room_full: whether the host has Pro (unknown → no note). */
  hostIsPro?: boolean;
  /** True while a game is running: no upsell during play (invariant). */
  inPlay?: boolean;
  /** kicked: minutes until the player may rejoin. */
  minutes?: number;
  /** banned: ISO end of the ban. */
  until?: string;
}

export interface ErrorStateProps {
  code: string;
  params?: ErrorStateParams;
  /** Retry the failed action; without it the state offers "Till startsidan" instead. */
  onRetry?: () => void;
  testID?: string;
}

function formatUntil(iso: string | undefined, language: Language): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(localeOf(language), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: timeZoneOf(useSettings.getState().gameLanguage),
  });
}

/**
 * Friendly, never-mocking error state with one next action (§9.3 #19). Render it in place of a
 * screen whose action failed with `code`.
 */
export function ErrorState({ code, params = {}, onRetry, testID }: ErrorStateProps) {
  const t = useT();
  const language = useLanguage();
  const kind = stateKindFor(code);

  const home: StateAction = { label: t('state.home'), onPress: () => router.replace('/') };
  const retry: StateAction = onRetry ? { label: t('state.retry'), onPress: onRetry } : home;
  const createOwn: StateAction = {
    label: t('state.createOwn'),
    onPress: () => router.replace('/room/create'),
  };

  let title: string;
  let body: string;
  let note: string | undefined;
  let primary: StateAction = home;
  let secondary: StateAction | undefined;

  switch (kind) {
    case 'offline':
      title = t('state.offline.title');
      body = t('state.offline.body');
      primary = retry;
      secondary = { label: t('state.offline.solo'), onPress: () => router.push('/solo') };
      break;
    case 'roomFull': {
      title = t('state.roomFull.title');
      body =
        params.max === undefined
          ? t('state.roomFull.bodyUnknown')
          : t('state.roomFull.body', { max: params.max });
      const upsell =
        params.hostIsPro === false && params.max === FREE_MAX_PLAYERS && !params.inPlay;
      if (upsell && purchasesAvailable()) {
        note = t('upsell.roomFull');
        secondary = { label: t('state.readMore'), onPress: () => router.push('/store') };
      } else if (upsell) {
        // The browser game sells nothing (BJ-282).
        note = t('upsell.web');
        secondary = { label: t('upsell.download'), onPress: openAppDownload };
      }
      break;
    }
    case 'roomClosed':
      title = t('state.roomClosed.title');
      body = t('state.roomClosed.body');
      secondary = createOwn;
      break;
    case 'roomNotFound':
      title = t('state.roomNotFound.title');
      body = t('state.roomNotFound.body');
      break;
    case 'wrongPassword':
      title = t('state.wrongPassword.title');
      body = t('state.wrongPassword.body');
      primary = retry;
      secondary = onRetry ? home : undefined;
      break;
    case 'kicked':
      title = t('state.kicked.title');
      body =
        params.minutes === undefined
          ? t('state.kicked.body')
          : t('state.kickedBan.body', { minutes: params.minutes });
      break;
    case 'blocked':
      title = t('state.blocked.title');
      body = t('state.blocked.body');
      secondary = createOwn;
      break;
    case 'banned': {
      const email = getAppInfo().contactEmail;
      const until = formatUntil(params.until, language);
      title = t('state.banned.title');
      body = until
        ? t('state.banned.body', { until, email })
        : t('state.banned.bodyNoDate', { email });
      secondary = {
        label: t('state.banned.email'),
        onPress: () => void openExternal(`mailto:${email}`),
      };
      break;
    }
    case 'versionTooOld':
      title = t('state.versionTooOld.title');
      body = t('state.versionTooOld.body');
      primary = {
        label: t('state.versionTooOld.action'),
        onPress: () => void openExternal(PLAY_STORE_URL),
      };
      break;
    case 'unknownCountry':
      title = t('state.versionTooOld.title');
      body = t('state.unknownCountry.body');
      primary = {
        label: t('state.versionTooOld.action'),
        onPress: () => void openExternal(PLAY_STORE_URL),
      };
      secondary = home;
      break;
    case 'unknown':
      title = t('state.unknown.title');
      body = t('state.unknown.body');
      primary = retry;
      secondary = onRetry ? home : undefined;
      break;
  }

  return (
    <StateScreen
      testID={testID ?? `state-${kind}`}
      icon={<Ornament />}
      title={title}
      body={body}
      note={note}
      primary={primary}
      secondary={secondary}
    />
  );
}
