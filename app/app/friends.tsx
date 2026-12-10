import { router } from 'expo-router';

import { FriendsScreen } from '@/screens/friends/FriendsScreen';

export default function FriendsRoute() {
  return (
    <FriendsScreen
      onBack={() => router.back()}
      onJoin={(code) => router.push({ pathname: '/r/[code]', params: { code } })}
    />
  );
}
