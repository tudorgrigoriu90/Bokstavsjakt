import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { UnusedAppBanner } from './UnusedAppBanner';

/**
 * BJ-462: Android's "Manage app if unused" removes permissions and stops notifications of an app
 * not opened for a while, so a player who turned notifications on is asked to switch it off.
 */
describe('UnusedAppBanner (BJ-462)', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    resetStores();
  });

  it('shows nothing before the one-time permission ask', async () => {
    await render(<UnusedAppBanner />);
    expect(screen.queryByTestId('unused-app-banner')).toBeNull();
  });

  it('the default notifications count once the permission was asked (BJ-489)', async () => {
    useSettings.getState().update({ notificationsAsked: true });
    await render(<UnusedAppBanner />);
    expect(screen.getByTestId('unused-app-banner')).toBeTruthy();
  });

  it('asks to turn the setting off and opens the app settings', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    useSettings.getState().update({ invitePush: true, notificationsAsked: true });
    await render(<UnusedAppBanner />);
    expect(screen.getByTestId('unused-app-banner')).toBeTruthy();
    expect(screen.getByText(/Manage app if unused/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Öppna inställningar' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('stays closed once the player closes it', async () => {
    useSettings.getState().update({ reminderEnabled: true, notificationsAsked: true });
    await render(<UnusedAppBanner />);
    await fireEvent.press(screen.getByRole('button', { name: 'Stäng' }));
    expect(screen.queryByTestId('unused-app-banner')).toBeNull();
    expect(useSettings.getState().unusedAppHintDismissed).toBe(true);
  });

  it('is not shown on iOS or the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    useSettings.getState().update({ friendReminder: true, notificationsAsked: true });
    await render(<UnusedAppBanner />);
    expect(screen.queryByTestId('unused-app-banner')).toBeNull();
  });
});
