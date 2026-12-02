/**
 * Shared test helpers for app tests (import from 'test/utils' via a relative path).
 * - `setTheme` / `resetStores` put the zustand stores into a known state between tests.
 */
import { useSettings, type ThemePreference } from '../src/stores/settings';

export function setTheme(theme: ThemePreference): void {
  useSettings.setState({ theme });
}

export function resetStores(): void {
  useSettings.setState({ theme: 'system', language: 'sv' });
}
