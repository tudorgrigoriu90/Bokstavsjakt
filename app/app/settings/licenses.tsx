import { router } from 'expo-router';

import { LicensesScreen } from '@/screens/about/LicensesScreen';

export default function LicensesRoute() {
  return <LicensesScreen onBack={() => router.back()} />;
}
