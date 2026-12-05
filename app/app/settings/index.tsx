import { router } from 'expo-router';
import { useState } from 'react';

import { showToast } from '@/components/Toast';
import { useT } from '@/i18n';
import { DeleteDataDialog } from '@/screens/settings/DeleteDataDialog';
import { SettingsScreen } from '@/screens/settings/SettingsScreen';
import { useSession } from '@/stores/session';

export default function SettingsRoute() {
  const t = useT();
  const ageConfirmed = useSession((s) => s.profile?.ageConfirmed ?? false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <>
      <SettingsScreen
        under13={!ageConfirmed}
        onBack={() => router.back()}
        onOpenBlocked={() => router.push('/settings/blocked')}
        onOpenAbout={() => router.push('/settings/about')}
        onEditProfile={() => router.push('/profile/edit')}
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
