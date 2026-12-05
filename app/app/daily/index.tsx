import { router } from 'expo-router';

import { DailyScreen } from '@/screens/daily/DailyScreen';

export default function DailyRoute() {
  return (
    <DailyScreen
      onBack={() => router.back()}
      onOpenLeaderboard={() => router.push('/daily/leaderboard')}
    />
  );
}
