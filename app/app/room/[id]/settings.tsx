import { useLocalSearchParams } from 'expo-router';

import { CreateRoomScreen } from '@/screens/room/CreateRoomScreen';

/** Room settings edit for the host (BJ-158): Create room in edit mode. */
export default function RoomSettingsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CreateRoomScreen editRoomId={id ?? ''} />;
}
