import { router } from 'expo-router';

import { PrivateLeaguesScreen } from '@/screens/daily/PrivateLeaguesScreen';

/** `/daily/private`: friend and office leagues (BJ-343), reached from the daily leaderboard. */
export default function PrivateLeaguesRoute() {
  return <PrivateLeaguesScreen onBack={() => router.back()} />;
}
