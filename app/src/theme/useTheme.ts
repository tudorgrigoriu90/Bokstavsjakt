import { useColorScheme } from 'react-native';

import { useSettings, type ThemePreference } from '../stores/settings';
import { themes, type Theme, type ThemeName } from './tokens';

export function resolveThemeName(
  preference: ThemePreference,
  system: string | null | undefined,
): ThemeName {
  if (preference !== 'system') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

/** The active theme: the Settings choice, or the system colour scheme. */
export function useTheme(): Theme {
  const system = useColorScheme();
  const preference = useSettings((s) => s.theme);
  return themes[resolveThemeName(preference, system)];
}
