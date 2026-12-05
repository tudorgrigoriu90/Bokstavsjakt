import { router } from 'expo-router';

import { ProfileScreen } from '@/screens/onboarding/ProfileScreen';

export default function EditProfileRoute() {
  return <ProfileScreen mode="edit" onBack={() => router.back()} onDone={() => router.back()} />;
}
