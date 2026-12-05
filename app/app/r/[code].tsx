import { InviteScreen } from '@/screens/join/InviteScreen';
import { useLocalSearchParams } from 'expo-router';

/** `/r/<CODE>`: invite links (`bokstavsjakt://r/…`, `https://…/r/…`) open the join flow (BJ-141). */
export default function InviteRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <InviteScreen code={code ?? ''} />;
}
