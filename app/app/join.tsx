import { router, useLocalSearchParams } from 'expo-router';

import { JoinScreen } from '@/screens/join/JoinScreen';

/** `/join` (Home "Gå med med kod"); `?code=` pre-fills the field. */
export default function JoinRoute() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  return <JoinScreen initialCode={code?.toUpperCase()} onBack={() => router.back()} />;
}
