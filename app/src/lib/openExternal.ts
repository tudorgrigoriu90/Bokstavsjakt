import { Linking } from 'react-native';

import { showToast } from '../components/Toast';
import { t } from '../i18n';

/** Opens a URL (https/mailto) outside the app; shows a gentle toast when nothing can handle it. */
export async function openExternal(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    showToast(t('about.openFailed'), 'error');
    return false;
  }
}
