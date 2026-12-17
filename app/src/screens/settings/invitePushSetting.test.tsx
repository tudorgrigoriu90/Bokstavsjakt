import { fireEvent, render, screen } from '@testing-library/react-native';

import { disableInvitePush, enableInvitePush } from '@/notifications/invitePush';
import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { SettingsScreen } from './SettingsScreen';

jest.mock('@/notifications/invitePush', () => ({
  enableInvitePush: jest.fn(async () => 'ok'),
  disableInvitePush: jest.fn(async () => true),
}));
const enable = jest.mocked(enableInvitePush);
const disable = jest.mocked(disableInvitePush);

const renderSettings = () =>
  render(
    <SettingsScreen
      onBack={jest.fn()}
      onOpenBlocked={jest.fn()}
      onOpenAbout={jest.fn()}
      under13={false}
    />,
  );
const toggle = (on: boolean) =>
  fireEvent(screen.getByRole('switch', { name: 'Inbjudningar från vänner' }), 'valueChange', on);

// These tests start from notifications off (on by default since BJ-489) to drive the toggles.
const notificationsOff = () =>
  useSettings.setState({ reminderEnabled: false, friendReminder: false, invitePush: false });
beforeEach(notificationsOff);

afterEach(() => {
  resetStores();
  jest.clearAllMocks();
});

describe('invite pushes in Settings (BJ-241)', () => {
  it('is off by default and turns on only after the token is stored', async () => {
    await renderSettings();
    expect(useSettings.getState().invitePush).toBe(false);
    expect(
      screen.getByText(
        'En notis när en vän bjuder in dig till ett rum eller någon vill bli din vän.',
      ),
    ).toBeOnTheScreen();
    await toggle(true);
    expect(enable).toHaveBeenCalledWith('sv');
    expect(useSettings.getState().invitePush).toBe(true);
  });

  it('explains why it stayed off', async () => {
    await renderSettings();
    enable.mockResolvedValueOnce('denied');
    await toggle(true);
    expect(
      screen.getByText('Notiser är avstängda för appen i telefonens inställningar.'),
    ).toBeOnTheScreen();
    enable.mockResolvedValueOnce('unavailable');
    await toggle(true);
    expect(
      screen.getByText('Notiser från vänner fungerar inte i den här versionen av appen.'),
    ).toBeOnTheScreen();
    enable.mockResolvedValueOnce('failed');
    await toggle(true);
    expect(screen.getByText('Det gick inte att slå på notiserna. Försök igen.')).toBeOnTheScreen();
    expect(useSettings.getState().invitePush).toBe(false);
  });

  it('turning it off deletes the token; a failure keeps it on', async () => {
    useSettings.setState({ invitePush: true });
    await renderSettings();
    disable.mockResolvedValueOnce(false);
    await toggle(false);
    expect(useSettings.getState().invitePush).toBe(true);
    expect(screen.getByText('Det gick inte att slå på notiserna. Försök igen.')).toBeOnTheScreen();
    await toggle(false);
    expect(useSettings.getState().invitePush).toBe(false);
  });
});
