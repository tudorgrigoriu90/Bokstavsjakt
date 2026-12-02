import { ListRow } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { getAppInfo, type AppInfo } from '@/config/appInfo';
import { useLanguage, useT } from '@/i18n';
import { openExternal } from '@/lib/openExternal';

export interface AboutScreenProps {
  onBack: () => void;
  onOpenLicenses: () => void;
  onHowToPlay: () => void;
  /** Injected in tests; defaults to the bundled app config. */
  info?: AppInfo;
}

/** "Om appen" (FR-113, docs/design/17-settings.md): version, policies, licences, contact. */
export function AboutScreen({
  onBack,
  onOpenLicenses,
  onHowToPlay,
  info = getAppInfo(),
}: AboutScreenProps) {
  const t = useT();
  const language = useLanguage();
  const privacy = t('about.privacy');
  const terms = t('about.terms');
  return (
    <Screen
      header={<TopBar title={t('about.title')} onBack={onBack} backLabel={t('common.back')} />}
    >
      <Text variant="heading">
        {t('about.version', { version: info.version, build: info.build })}
      </Text>
      <ListRow
        label={privacy}
        role="link"
        trailing="external"
        accessibilityLabel={t('about.opensInBrowser', { label: privacy })}
        onPress={() => void openExternal(info.privacyUrl(language))}
      />
      <ListRow
        label={terms}
        role="link"
        trailing="external"
        accessibilityLabel={t('about.opensInBrowser', { label: terms })}
        onPress={() => void openExternal(info.termsUrl(language))}
      />
      <ListRow label={t('about.licenses')} onPress={onOpenLicenses} />
      <ListRow
        label={t('about.contact', { email: info.contactEmail })}
        role="link"
        trailing="none"
        accessibilityLabel={t('about.contactA11y', { email: info.contactEmail })}
        onPress={() => void openExternal(`mailto:${info.contactEmail}`)}
      />
      <ListRow label={t('about.howToPlay')} onPress={onHowToPlay} />
    </Screen>
  );
}
