import { router } from 'expo-router';

import { SettingsScreen } from '@/screens/settings/SettingsScreen';
import { useSession } from '@/stores/session';

export default function SettingsRoute() {
  const ageConfirmed = useSession((s) => s.profile?.ageConfirmed ?? false);
  return (
    <SettingsScreen
      under13={!ageConfirmed}
      onBack={() => router.back()}
      onOpenBlocked={() => router.push('/settings/blocked')}
      onOpenAbout={() => router.push('/settings/about')}
      onEditProfile={() => router.push('/profile/edit')}
    />
  );
}
