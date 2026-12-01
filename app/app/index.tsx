import { Text, View } from 'react-native';

import { APP_NAME } from '@/config/brand';

export default function Home() {
  return (
    <View>
      <Text accessibilityRole="header">{APP_NAME}</Text>
    </View>
  );
}
