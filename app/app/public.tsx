import { router } from 'expo-router';

import { PublicRoomsScreen } from '@/screens/public/PublicRoomsScreen';

/** `/public`: public rooms and Snabbspel (BJ-160), reached from Home while the flag is on. */
export default function PublicRoomsRoute() {
  return <PublicRoomsScreen onBack={() => router.back()} />;
}
