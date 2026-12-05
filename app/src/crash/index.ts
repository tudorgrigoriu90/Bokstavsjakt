import type * as SentryModule from '@sentry/react-native';
import type { ErrorEvent, ReactNativeOptions } from '@sentry/react-native';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@bokstavsjakt/game-core';

import { analyticsAllowed } from '../analytics';
import { useAnswers } from '../stores/answers';
import { useDailyDraft } from '../stores/dailyDraft';
import { useSession } from '../stores/session';
import { useSettings } from '../stores/settings';

/** The part of `@sentry/react-native` used here; injectable for tests. */
export interface CrashSdk {
  init: (options: CrashOptions) => void;
  close: () => Promise<unknown>;
}

export interface CrashOptions {
  dsn: string;
  environment?: string;
  sendDefaultPii: false;
  enableAutoSessionTracking: true;
  beforeSend: (event: ErrorEvent, hint: unknown) => ErrorEvent | null;
  beforeBreadcrumb: (crumb: unknown) => null;
}

const CODE_RE = new RegExp(`\\b[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}\\b`, 'gu');

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

export interface ScrubContext {
  nickname: string | null;
  /** The answers being typed right now (room round, daily, solo). */
  answers: readonly string[];
}

function maskText(text: string, ctx: ScrubContext): string {
  let out = text.replace(CODE_RE, (m) => (/\d/u.test(m) ? '[code]' : m));
  for (const answer of ctx.answers) {
    if (answer.trim().length > 0) out = out.split(answer.trim()).join('[answer]');
  }
  if (ctx.nickname) out = out.replace(new RegExp(escapeRe(ctx.nickname), 'gu'), '[nickname]');
  return out;
}

/**
 * NFR-OBS-2: no PII leaves the phone. Drops the user, breadcrumbs (console/UI text could hold
 * answers or chat), extras and request bodies (chat text travels there), and masks room codes,
 * the nickname and the answers being typed in the message and exception texts. Room codes always
 * contain a digit, so plain upper-case words of the same length are left alone.
 */
export function scrubEvent(event: ErrorEvent, ctx: ScrubContext): ErrorEvent {
  const { user: _user, breadcrumbs: _crumbs, extra: _extra, request, ...rest } = event;
  const out: ErrorEvent = { ...rest };
  if (request) out.request = { url: request.url };
  if (event.message !== undefined) out.message = maskText(event.message, ctx);
  if (event.exception?.values) {
    out.exception = {
      ...event.exception,
      values: event.exception.values.map((v) =>
        v.value === undefined ? v : { ...v, value: maskText(v.value, ctx) },
      ),
    };
  }
  return out;
}

function currentContext(): ScrubContext {
  return {
    nickname: useSession.getState().profile?.nickname ?? null,
    answers: [...useAnswers.getState().answers, ...(useDailyDraft.getState().draft?.answers ?? [])],
  };
}

/** Reports go to Sentry's EU region only (BJ-321 AC3). */
export function isEuDsn(dsn: string | undefined): dsn is string {
  if (!dsn) return false;
  try {
    return new URL(dsn).hostname.endsWith('.de.sentry.io');
  } catch {
    return false;
  }
}

/**
 * Root-layout effect: Sentry runs only while the player has consented and confirmed 13+ (the same
 * rule as analytics) and a Director-provided EU DSN is configured (OQ-5); otherwise nothing is
 * initialised. Withdrawing consent closes the client at once. Returns a stop function.
 */
export function startCrashReporting({
  dsn,
  sdk,
  environment,
}: {
  dsn: string | undefined;
  sdk: CrashSdk;
  environment?: string;
}): () => void {
  if (!isEuDsn(dsn)) return () => undefined;
  let running = false;
  const options: CrashOptions = {
    dsn,
    environment,
    sendDefaultPii: false,
    enableAutoSessionTracking: true,
    beforeSend: (event) => scrubEvent(event, currentContext()),
    beforeBreadcrumb: () => null,
  };
  const sync = () => {
    const allowed = analyticsAllowed();
    if (allowed && !running) {
      running = true;
      sdk.init(options);
    } else if (!allowed && running) {
      running = false;
      void sdk.close();
    }
  };
  sync();
  const unsubSettings = useSettings.subscribe(sync);
  const unsubSession = useSession.subscribe(sync);
  return () => {
    unsubSettings();
    unsubSession();
  };
}

function loadSentry(): typeof SentryModule {
  // Loaded on first use only: without consent and a DSN the SDK is never touched.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@sentry/react-native') as typeof SentryModule;
}

/** The real SDK. */
export const sentrySdk: CrashSdk = {
  init: (options) => loadSentry().init(options as ReactNativeOptions),
  close: () => loadSentry().close(),
};
