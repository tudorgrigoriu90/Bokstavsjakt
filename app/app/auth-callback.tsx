import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator } from 'react-native';

import { completeGoogleAuth, type GoogleAuthResult } from '@/account/googleAccount';
import { StateScreen } from '@/components/StateScreen';
import { showToast } from '@/components/Toast';
import { useT } from '@/i18n';

const TONE: Record<GoogleAuthResult, 'success' | 'info' | 'error'> = {
  linked: 'success',
  signedIn: 'success',
  cancelled: 'info',
  alreadyLinked: 'error',
  failed: 'error',
};

/** Google sends the player back here after linking or signing in (BJ-137). */
export default function AuthCallbackRoute() {
  const t = useT();
  const params = useLocalSearchParams<{ code?: string; error?: string; error_code?: string }>();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void completeGoogleAuth({
      code: params.code,
      error: params.error,
      errorCode: params.error_code,
    })
      .catch((): GoogleAuthResult => 'failed')
      .then((result) => {
        showToast(t(`account.result.${result}`), TONE[result]);
        router.replace('/settings');
      });
  }, [params.code, params.error, params.error_code, t]);

  return <StateScreen title={t('account.finishing')} icon={<ActivityIndicator />} />;
}
