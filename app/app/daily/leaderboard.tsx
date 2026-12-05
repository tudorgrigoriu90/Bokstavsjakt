import { router } from 'expo-router';

import { DailyLeaderboardScreen } from '@/screens/daily/DailyLeaderboardScreen';

export default function DailyLeaderboardRoute() {
  return <DailyLeaderboardScreen onBack={() => router.back()} />;
}
