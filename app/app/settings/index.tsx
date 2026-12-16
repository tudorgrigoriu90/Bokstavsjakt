import { router } from 'expo-router';
import { useState } from 'react';

import { toApiError } from '@/api/errors';
import { showToast } from '@/components/Toast';
import { errorMessage, useT } from '@/i18n';
import { exportMyDataAsFile } from '@/privacy/exportMyData';
import { DeleteDataDialog } from '@/screens/settings/DeleteDataDialog';
import { SettingsScreen } from '@/screens/settings/SettingsScreen';
import { useSession } from '@/stores/session';

export default function SettingsRoute() {
  const t = useT();
  const ageConfirmed = useSession((s) => s.profile?.ageConfirmed ?? false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exporting, setExporting] = useState(false);
  return (
    <>
      <SettingsScreen
        under13={!ageConfirmed}
        onBack={() => router.back()}
        onOpenBlocked={() => router.push('/settings/blocked')}
        onOpenAbout={() => router.push('/settings/about')}
        onOpenHowToPlay={() => router.push('/settings/how-to-play')}
        onEditProfile={() => router.push('/profile/edit')}
        onExport={() => {
          if (exporting) return;
          setExporting(true);
          exportMyDataAsFile({ now: new Date(), dialogTitle: t('settings.exportReady') })
            .catch((err: unknown) => showToast(errorMessage(t, toApiError(err).code), 'error'))
            .finally(() => setExporting(false));
        }}
        onDelete={() => setConfirmDelete(true)}
      />
      <DeleteDataDialog
        visible={confirmDelete}
        onDismiss={() => setConfirmDelete(false)}
        onDeleted={() => {
          setConfirmDelete(false);
          // Back to first launch: the index route sends a fresh device to onboarding.
          router.dismissTo('/');
          showToast(t('settings.deleteDone'), 'success');
        }}
      />
    </>
  );
}
