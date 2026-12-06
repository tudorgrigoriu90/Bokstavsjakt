import { Pressable } from 'react-native';

import { Text } from '@/components/Text';
import { PLAY_STORE_URL } from '@/config/brand';
import { useT } from '@/i18n';
import { openExternal } from '@/lib/openExternal';

/** Opens the app's store page (the browser game sells nothing itself, BJ-282). */
export function openAppDownload(): void {
  void openExternal(PLAY_STORE_URL);
}

/** The "Ladda ner appen" link used in place of "Läs mer" in the browser game. */
export function DownloadAppLink() {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t('upsell.download')}
      onPress={openAppDownload}
      hitSlop={12}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text color="link" style={{ textDecorationLine: 'underline' }}>
        {t('upsell.download')}
      </Text>
    </Pressable>
  );
}
