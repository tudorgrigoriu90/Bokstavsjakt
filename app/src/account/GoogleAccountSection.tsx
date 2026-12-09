import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { toApiError } from '@/api/errors';
import { getSupabase } from '@/api/supabase';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { SectionHeader } from '@/components/ListRow';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { errorMessage, useT } from '@/i18n';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme/useTheme';

import { isGoogleLinked, startGoogleLink, startGoogleSignIn, type OpenUrl } from './googleAccount';

export interface GoogleAccountSectionProps {
  /** Test hook; the default opens the system browser. */
  openUrl?: OpenUrl;
}

/** Settings → Konto (BJ-137): link Google, or sign in with a linked Google account. */
export function GoogleAccountSection({ openUrl }: GoogleAccountSectionProps) {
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

  const run = async (start: (open?: OpenUrl) => Promise<void>) => {
    setBusy(true);
    try {
      await start(openUrl);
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
              onPress={() => void run(startGoogleLink)}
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
                void run(startGoogleSignIn);
              }}
            />
          </>
        }
      />
    </>
  );
}
