import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { toApiError } from '@/api/errors';
import { getSupabase } from '@/api/supabase';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { SectionHeader } from '@/components/ListRow';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { NATIVE_GOOGLE_SIGN_IN } from '@/config/brand';
import { errorMessage, useT } from '@/i18n';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme/useTheme';

import {
  isGoogleLinked,
  nativeGoogleAuth,
  startGoogleLink,
  startGoogleSignIn,
  RESULT_TONE,
  type GoogleAuthResult,
  type OpenUrl,
} from './googleAccount';
import { googleIdToken, type GetIdToken } from './nativeGoogle';

export interface GoogleAccountSectionProps {
  /** Test hook; the default opens the system browser. */
  openUrl?: OpenUrl;
  /** Android's account picker (BJ-450); `null` uses the browser round trip (web, iOS). */
  idToken?: GetIdToken | null;
}

/** Settings → Konto (BJ-137): link Google, or sign in with a linked Google account. */
export function GoogleAccountSection({
  openUrl,
  idToken = defaultIdToken(Platform.OS, NATIVE_GOOGLE_SIGN_IN),
}: GoogleAccountSectionProps) {
  const t = useT();
  const { spacing } = useTheme();
  const userId = useSession((s) => s.userId);
  const [linked, setLinked] = useState<boolean | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void getSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (live) setLinked(isGoogleLinked(data.session?.user));
      });
    return () => {
      live = false;
    };
  }, [userId]);

  const run = async (start: (open?: OpenUrl) => Promise<void>, mode: 'link' | 'signIn') => {
    setBusy(true);
    try {
      if (!idToken) {
        await start(openUrl);
        return;
      }
      let reason: string | null = null;
      const result = await nativeGoogleAuth(mode, idToken).catch(
        (err: unknown): GoogleAuthResult => {
          reason = googleErrorReason(err);
          return 'failed';
        },
      );
      // BJ-477: Google refuses the picker when the app's signature is not set up for this
      // Google project (DEVELOPER_ERROR, 10); the browser round trip needs no signature.
      if (reason !== null && SIGNATURE_ERRORS.has(reason)) {
        await start(openUrl);
        return;
      }
      // BJ-471: name Google's reason (e.g. DEVELOPER_ERROR) so a setup problem can be found.
      showToast(
        reason ? t('account.result.failedCode', { code: reason }) : t(`account.result.${result}`),
        RESULT_TONE[result],
      );
      if (result === 'linked') setLinked(true);
    } catch (err) {
      showToast(errorMessage(t, toApiError(err).code), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (linked === null) return null;
  return (
    <>
      <SectionHeader title={t('account.section')} />
      <View style={{ gap: spacing.sm, paddingVertical: spacing.sm }}>
        {linked ? (
          <>
            <Text variant="bodyBold">{t('account.linked')}</Text>
            <Text color="textMuted">{t('account.linkedHelp')}</Text>
          </>
        ) : (
          <>
            <Text color="textMuted">{t('account.help')}</Text>
            <Button
              label={t('account.link')}
              loading={busy}
              onPress={() => void run(startGoogleLink, 'link')}
            />
            <Button
              variant="secondary"
              label={t('account.signIn')}
              disabled={busy}
              onPress={() => setConfirm(true)}
            />
          </>
        )}
      </View>
      <Dialog
        visible={confirm}
        title={t('account.signInTitle')}
        body={t('account.signInBody')}
        onDismiss={() => setConfirm(false)}
        dismissLabel={t('common.close')}
        actions={
          <>
            <Button
              variant="secondary"
              label={t('common.cancel')}
              onPress={() => setConfirm(false)}
            />
            <Button
              label={t('account.signInConfirm')}
              onPress={() => {
                setConfirm(false);
                void run(startGoogleSignIn, 'signIn');
              }}
            />
          </>
        }
      />
    </>
  );
}

/** The picker on Android when it is switched on (BJ-479), else the browser round trip. */
export function defaultIdToken(os: string, nativeOn: boolean): GetIdToken | null {
  return nativeOn && os === 'android' ? googleIdToken : null;
}

/** Google's codes for an app signature it does not know (DEVELOPER_ERROR). */
const SIGNATURE_ERRORS = new Set(['DEVELOPER_ERROR', '10']);

/** A short reason from a native Google sign-in error: its code, else its message (BJ-471). */
export function googleErrorReason(err: unknown): string | null {
  const e = err as { code?: unknown; message?: unknown } | null;
  if (typeof e?.code === 'string' || typeof e?.code === 'number') return String(e.code);
  if (typeof e?.message === 'string' && e.message) return e.message.slice(0, 60);
  return null;
}
