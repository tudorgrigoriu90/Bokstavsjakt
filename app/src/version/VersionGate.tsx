import type { ReactNode } from 'react';

import { ErrorState } from '@/screens/errors/ErrorState';

import { useAppVersion } from './appVersion';

/** Below the minimum version the whole app is replaced by "Dags att uppdatera" (no way back). */
export function VersionGate({ children }: { children: ReactNode }) {
  const required = useAppVersion((s) => s.updateRequired);
  if (!required) return <>{children}</>;
  return <ErrorState code="update_required" />;
}
