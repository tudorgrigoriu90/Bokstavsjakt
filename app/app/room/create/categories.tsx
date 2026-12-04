import { router } from 'expo-router';

import { CategoryPickerScreen } from '@/screens/categories/CategoryPickerScreen';

export default function CategoryPickerRoute() {
  return <CategoryPickerScreen onDone={() => router.back()} onBack={() => router.back()} />;
}
