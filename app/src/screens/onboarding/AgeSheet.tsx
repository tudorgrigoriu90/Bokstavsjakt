import { useState } from 'react';

import { ApiError } from '../../api/errors';
import { updateProfile } from '../../api/profile';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { showToast } from '../../components/Toast';
import { errorMessage, useT } from '../../i18n';
import { useSession } from '../../stores/session';

export interface AgeSheetProps {
  visible: boolean;
  /** Called with the saved answer. */
  onAnswered: (ageConfirmed: boolean) => void;
  /** Settings may let the player close without changing the answer. */
  onDismiss?: () => void;
}

/**
 * "Hur gammal är du?" (FR-005, docs/design/01 step C). Saves `ageConfirmed` with update_profile.
 * Reused by Settings to revisit the choice (BJ-135 AC4).
 */
export function AgeSheet({ visible, onAnswered, onDismiss }: AgeSheetProps) {
  const t = useT();
  const setProfile = useSession((s) => s.setProfile);
  const [saving, setSaving] = useState<boolean | null>(null);

  async function answer(ageConfirmed: boolean) {
    setSaving(ageConfirmed);
    try {
      setProfile(await updateProfile({ ageConfirmed }));
      onAnswered(ageConfirmed);
    } catch (err) {
      showToast(errorMessage(t, err instanceof ApiError ? err.code : 'unknown'), 'error');
    } finally {
      setSaving(null);
    }
  }

  return (
    <Sheet
      visible={visible}
      title={t('onboarding.age.title')}
      body={t('onboarding.age.body')}
      onDismiss={onDismiss}
      dismissLabel={t('common.close')}
      testID="age-sheet"
    >
      <Button
        variant="tertiary"
        label={t('onboarding.age.no')}
        onPress={() => void answer(false)}
        loading={saving === false}
        disabled={saving === true}
      />
      <Button
        label={t('onboarding.age.yes')}
        onPress={() => void answer(true)}
        loading={saving === true}
        disabled={saving === false}
      />
    </Sheet>
  );
}
