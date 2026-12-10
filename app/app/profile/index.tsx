import { router } from 'expo-router';

import { ProfileStatsScreen } from '@/screens/profile/ProfileStatsScreen';

export default function ProfileRoute() {
  return (
    <ProfileStatsScreen
      onBack={() => router.back()}
      onEdit={() => router.push('/profile/edit')}
      onExtended={() => router.push('/profile/stats')}
      onWrapped={() => router.push('/profile/wrapped')}
    />
  );
}
