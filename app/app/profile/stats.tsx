import { router } from 'expo-router';

import { ExtendedStatsScreen } from '@/screens/profile/ExtendedStatsScreen';

export default function ExtendedStatsRoute() {
  return (
    <ExtendedStatsScreen
      onBack={() => router.back()}
      onOpenStore={() => router.push({ pathname: '/store', params: { from: 'profile' } })}
    />
  );
}
