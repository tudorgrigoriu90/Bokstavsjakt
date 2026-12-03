import { setAnalyticsConsent } from '../../analytics';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { getAppInfo } from '../../config/appInfo';
import { useLanguage, useT } from '../../i18n';
import { openExternal } from '../../lib/openExternal';

export interface ConsentSheetProps {
  visible: boolean;
  /** Called with the choice after it has been stored. */
  onAnswered: (granted: boolean) => void;
}

/**
 * Analytics / crash-reporting consent (FR-006, docs/design/01 step D). "Ja, gärna" and
 * "Nej tack" have equal weight (no dark pattern); dismissing counts as declined. Nothing is sent
 * before a choice (the analytics module is a no-op until `analyticsConsent === true`).
 */
export function ConsentSheet({ visible, onAnswered }: ConsentSheetProps) {
  const t = useT();
  const language = useLanguage();
  const choose = (granted: boolean) => {
    setAnalyticsConsent(granted);
    onAnswered(granted);
  };
  return (
    <Sheet
      visible={visible}
      title={t('onboarding.consent.title')}
      body={t('onboarding.consent.body')}
      onDismiss={() => choose(false)}
      dismissLabel={t('onboarding.consent.decline')}
      testID="consent-sheet"
    >
      <Button
        variant="link"
        label={t('onboarding.consent.readMore')}
        onPress={() => void openExternal(getAppInfo().privacyUrl(language))}
      />
      <Button
        variant="secondary"
        label={t('onboarding.consent.accept')}
        testID="consent-accept"
        onPress={() => choose(true)}
      />
      <Button
        variant="secondary"
        label={t('onboarding.consent.decline')}
        testID="consent-decline"
        onPress={() => choose(false)}
      />
    </Sheet>
  );
}
