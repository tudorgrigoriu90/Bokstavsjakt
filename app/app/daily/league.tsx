import { router } from 'expo-router';

import { LeagueScreen } from '@/screens/daily/LeagueScreen';

/** `/daily/league`: the Club league (BJ-342), reached from the daily leaderboard. */
export default function LeagueRoute() {
  return <LeagueScreen onBack={() => router.back()} />;
}
