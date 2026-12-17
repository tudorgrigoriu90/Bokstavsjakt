import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AccessibilityInfo, Linking } from 'react-native';

import { useToasts } from '@/components/Toast';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useCountryNotice } from '../country/country';
import { resetAppVersionForTests, useAppVersion } from '@/version/appVersion';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { BlockedScreen } from './BlockedScreen';
import { SettingsScreen, type SettingsScreenProps } from './SettingsScreen';

// These tests start from notifications off (on by default since BJ-489) to drive the toggles.
const notificationsOff = () =>
  useSettings.setState({ reminderEnabled: false, friendReminder: false, invitePush: false });
beforeEach(() => {
  notificationsOff();
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
  useToasts.setState({ current: null });
});

function renderSettings(overrides: Partial<SettingsScreenProps> = {}) {
  const props: SettingsScreenProps = {
    onBack: jest.fn(),
    onOpenBlocked: jest.fn(),
    onOpenAbout: jest.fn(),
    under13: false,
    ...overrides,
  };
  return { props, done: render(<SettingsScreen {...props} />) };
}

describe('SettingsScreen', () => {
  it('opens "Så spelar du" first in Settings (BJ-484)', async () => {
    const onOpenHowToPlay = jest.fn();
    await renderSettings({ onOpenHowToPlay }).done;
    await fireEvent.press(screen.getByRole('button', { name: 'Så spelar du' }));
    expect(onOpenHowToPlay).toHaveBeenCalled();
  });

  it('shows every section with a Swedish title', async () => {
    await renderSettings().done;
    expect(screen.getByRole('header', { name: 'Inställningar' })).toBeOnTheScreen();
    for (const name of ['Profil', 'Din data', 'Spelet', 'Påminnelser', 'Integritet']) {
      expect(screen.getByRole('header', { name })).toBeOnTheScreen();
    }
  });

  it('switches between Svenska and Română at once, English stays hidden (BJ-351)', async () => {
    await renderSettings().done;
    expect(screen.queryByRole('radio', { name: 'English' })).toBeNull();
    // Each language carries its flag (BJ-362).
    expect(screen.getByText('🇷🇴 Română')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Română' }));
    expect(useSettings.getState().language).toBe('ro');
    expect(await screen.findByRole('header', { name: 'Setări' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Svenska' }));
    expect(await screen.findByRole('header', { name: 'Inställningar' })).toBeOnTheScreen();
  });

  it('toggles sound, music, haptics and reduce motion immediately', async () => {
    await renderSettings().done;
    await fireEvent(screen.getByRole('switch', { name: 'Ljud' }), 'valueChange', false);
    await fireEvent(screen.getByRole('switch', { name: 'Musik' }), 'valueChange', true);
    await fireEvent(screen.getByRole('switch', { name: 'Vibration' }), 'valueChange', false);
    expect(
      screen.getByText('Följer telefonens inställning tills du ändrar här.'),
    ).toBeOnTheScreen();
    await fireEvent(screen.getByRole('switch', { name: 'Minska rörelser' }), 'valueChange', true);
    expect(useSettings.getState()).toMatchObject({
      sound: false,
      music: true,
      haptics: false,
      reduceMotion: true,
    });
    expect(screen.queryByText('Följer telefonens inställning tills du ändrar här.')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Minska rörelser' })).toBeChecked();
    await fireEvent(screen.getByRole('switch', { name: 'Vibration' }), 'valueChange', true);
    expect(useSettings.getState().haptics).toBe(true);
  });

  it('chooses the theme', async () => {
    await renderSettings().done;
    await fireEvent.press(screen.getByRole('radio', { name: 'Mörkt' }));
    expect(useSettings.getState().theme).toBe('dark');
    await fireEvent.press(screen.getByRole('radio', { name: 'Auto' }));
    expect(useSettings.getState().theme).toBe('system');
  });

  it('chooses the answer layout, list by default (BJ-463)', async () => {
    await renderSettings().done;
    expect(screen.getByRole('radio', { name: 'Lista' })).toBeChecked();
    expect(screen.getByText('Kort: en kategori i taget – svep upp eller ned.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Kort' }));
    expect(useSettings.getState().answerLayout).toBe('cards');
  });

  it('shows the support address with a mailto link (BJ-235)', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderSettings().done;
    await fireEvent.press(
      screen.getByRole('button', { name: 'Skicka e-post till info@nytta-ai.se' }),
    );
    expect(open).toHaveBeenCalledWith('mailto:info@nytta-ai.se');
    expect(screen.getByText('Kontakt: info@nytta-ai.se')).toBeOnTheScreen();
  });

  it('hides free chat while the freeTextChat flag is off (BJ-331)', async () => {
    useAppVersion.setState({ flags: { freeTextChat: false } });
    useSettings.setState({ chatDefault: 'free' });
    await renderSettings().done;
    expect(screen.queryByRole('radio', { name: 'Fri chatt' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Snabbfraser' })).toBeChecked();
    resetAppVersionForTests();
  });

  it('shows the Google account section only while googleLinking is on (BJ-137)', async () => {
    fakeSupabase({}, { session: true });
    await renderSettings().done;
    expect(screen.queryByText('Konto')).toBeNull();
    useAppVersion.setState({ flags: { googleLinking: true } });
    await renderSettings().done;
    expect(await screen.findByRole('button', { name: 'Koppla Google-konto' })).toBeOnTheScreen();
    resetAppVersionForTests();
  });

  it('offers free chat as chat default only from 13 years', async () => {
    useAppVersion.setState({ flags: { freeTextChat: true } }); // off by default since BJ-371
    const { done } = renderSettings();
    await done;
    await fireEvent.press(screen.getByRole('radio', { name: 'Fri chatt' }));
    expect(useSettings.getState().chatDefault).toBe('free');
    await screen.rerender(
      <SettingsScreen
        onBack={jest.fn()}
        onOpenBlocked={jest.fn()}
        onOpenAbout={jest.fn()}
        under13
      />,
    );
    expect(screen.queryByRole('radio', { name: 'Fri chatt' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Snabbfraser' })).toBeChecked();
    expect(screen.getByText('Fri chatt är avstängd för din profil.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Av' }));
    expect(useSettings.getState().chatDefault).toBe('off');
  });

  it('turns the daily reminder on and picks a time', async () => {
    await renderSettings().done;
    const timeRow = screen.getByRole('button', { name: 'Tid för påminnelsen, 18:00' });
    expect(timeRow).toBeDisabled();
    expect(screen.getByText(/sista dagen för en säsong/u)).toBeOnTheScreen();
    await fireEvent(screen.getByRole('switch', { name: 'Dagens utmaning' }), 'valueChange', true);
    expect(useSettings.getState().reminderEnabled).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Tid för påminnelsen, 18:00' }));
    expect(screen.getByRole('header', { name: 'När vill du bli påmind?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'En timme senare' }));
    await fireEvent.press(screen.getByRole('button', { name: 'En kvart senare' }));
    await fireEvent.press(screen.getByRole('button', { name: 'En kvart tidigare' }));
    await fireEvent.press(screen.getByRole('button', { name: 'En kvart tidigare' }));
    await fireEvent.press(screen.getByRole('button', { name: 'En timme tidigare' }));
    await fireEvent.press(screen.getByRole('button', { name: 'En timme tidigare' }));
    expect(screen.getByLabelText('Tid för påminnelsen, 16:45')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Spara' }));
    expect(useSettings.getState().reminderTime).toBe('16:45');
  });

  it('asks for the OS permission only when turning the reminder on, and explains a refusal', async () => {
    const N = jest.mocked(Notifications);
    N.requestPermissionsAsync.mockResolvedValueOnce({
      granted: false,
      canAskAgain: false,
    } as never);
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderSettings().done;
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent(screen.getByRole('switch', { name: 'Dagens utmaning' }), 'valueChange', true);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(useSettings.getState().reminderEnabled).toBe(false);
    expect(
      screen.getByText('Notiser är avstängda för appen i telefonens inställningar.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Öppna inställningar' }));
    expect(openSettings).toHaveBeenCalled();
  });

  it('turns the evening friend reminder on and off (BJ-453)', async () => {
    await renderSettings().done;
    expect(screen.getByText(/fredagar och söndagar/u)).toBeOnTheScreen();
    const sw = () => screen.getByRole('switch', { name: 'Kvällsrunda med en vän' });
    await fireEvent(sw(), 'valueChange', true);
    expect(useSettings.getState().friendReminder).toBe(true);
    await fireEvent(sw(), 'valueChange', false);
    expect(useSettings.getState().friendReminder).toBe(false);
    jest.mocked(Notifications).requestPermissionsAsync.mockResolvedValueOnce({
      granted: false,
      canAskAgain: false,
    } as never);
    await fireEvent(sw(), 'valueChange', true);
    expect(useSettings.getState().friendReminder).toBe(false);
  });

  it('turning the reminder off needs no permission', async () => {
    useSettings.setState({ reminderEnabled: true });
    await renderSettings().done;
    await fireEvent(screen.getByRole('switch', { name: 'Dagens utmaning' }), 'valueChange', false);
    expect(useSettings.getState().reminderEnabled).toBe(false);
    expect(jest.mocked(Notifications).getPermissionsAsync).not.toHaveBeenCalled();
  });

  it('cancelling the time dialog keeps the old time', async () => {
    useSettings.setState({ reminderEnabled: true });
    await renderSettings().done;
    await fireEvent.press(screen.getByRole('button', { name: 'Tid för påminnelsen, 18:00' }));
    await fireEvent.press(screen.getByRole('button', { name: 'En timme senare' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Avbryt' }));
    expect(useSettings.getState().reminderTime).toBe('18:00');
    await fireEvent.press(screen.getByRole('button', { name: 'Tid för påminnelsen, 18:00' }));
    await fireEvent.press(screen.getByTestId('dialog-scrim', { includeHiddenElements: true }));
    expect(useSettings.getState().reminderTime).toBe('18:00');
  });

  it('gives and withdraws analytics consent', async () => {
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
    await renderSettings().done;
    const consent = screen.getByRole('switch', { name: 'Anonym statistik' });
    expect(consent).not.toBeChecked();
    await fireEvent(consent, 'valueChange', true);
    expect(useSettings.getState().analyticsConsent).toBe(true);
    await fireEvent(consent, 'valueChange', false);
    expect(useSettings.getState().analyticsConsent).toBe(false);
  });

  it('under 13 the statistics switch is replaced by a note (BJ-399)', async () => {
    useSession.setState({ profile: testProfile({ ageConfirmed: false }) });
    await renderSettings().done;
    expect(screen.queryByRole('switch', { name: 'Anonym statistik' })).toBeNull();
    expect(
      screen.getByText('Anonym statistik och felrapporter är alltid avstängda under 13 år.'),
    ).toBeOnTheScreen();
  });

  it('navigates to blocked players, about, profile, export and delete', async () => {
    const onEditProfile = jest.fn();
    const onExport = jest.fn();
    const onDelete = jest.fn();
    const { props, done } = renderSettings({ onEditProfile, onExport, onDelete });
    await done;
    await fireEvent.press(screen.getByRole('button', { name: 'Blockerade spelare' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Om appen' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Namn och figur' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Exportera mina data' }));
    const del = screen.getByRole('button', { name: 'Radera mina data' });
    expect(screen.getByHintText('Öppnar en bekräftelse')).toBe(del);
    await fireEvent.press(del);
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(props.onOpenBlocked).toHaveBeenCalled();
    expect(props.onOpenAbout).toHaveBeenCalled();
    expect(props.onBack).toHaveBeenCalled();
    expect(onEditProfile).toHaveBeenCalled();
    expect(onExport).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalled();
  });

  it('keeps data rows visible but disabled until their handlers exist', async () => {
    await renderSettings().done;
    expect(screen.getByRole('button', { name: 'Exportera mina data' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Radera mina data' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Namn och figur' })).toBeDisabled();
  });
});

const U1 = '00000000-0000-4000-8000-0000000000a1';
const U2 = '00000000-0000-4000-8000-0000000000a2';
const blocks = [
  { userId: U1, nickname: 'Alex', kind: 'block' as const },
  { userId: U2, nickname: 'Kim', kind: 'mute' as const },
];

describe('BlockedScreen', () => {
  it('lists blocked and muted players and unblocks one', async () => {
    const fake = fakeSupabase({ list_blocks: () => ({ blocks }), set_block: () => ({ ok: true }) });
    const onBack = jest.fn();
    await render(<BlockedScreen onBack={onBack} />);
    expect(await screen.findByText('Alex')).toBeOnTheScreen();
    expect(screen.getByText('Blockerad')).toBeOnTheScreen();
    expect(screen.getByText('Tystad')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ta bort blockering av Alex' }));
    expect(fake.rpc).toHaveBeenCalledWith('set_block', { p: { userId: U1, kind: null } });
    expect(screen.queryByText('Alex')).toBeNull();
    expect(useToasts.getState().current?.text).toBe('Alex är inte blockerad längre.');
    expect(screen.getByRole('button', { name: 'Sluta tysta Kim' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('shows the empty state', async () => {
    fakeSupabase({ list_blocks: () => ({ blocks: [] }) });
    await render(<BlockedScreen onBack={jest.fn()} />);
    expect(await screen.findByText('Du har inte blockerat någon.')).toBeOnTheScreen();
  });

  it('shows loading while the list is on its way', async () => {
    fakeSupabase({ list_blocks: () => new Promise(() => undefined) });
    await render(<BlockedScreen onBack={jest.fn()} />);
    expect(screen.getByLabelText('Laddar…')).toBeOnTheScreen();
  });

  it('shows an error with retry', async () => {
    let fail = true;
    fakeSupabase({
      list_blocks: () => {
        if (fail) throw rpcFailure('rate_limited');
        return { blocks };
      },
    });
    await render(<BlockedScreen onBack={jest.fn()} />);
    expect(
      await screen.findByText('Lugn i stormen! Vänta en stund och försök igen.'),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Kim')).toBeOnTheScreen();
  });

  it('keeps the row and shows a toast when unblocking fails', async () => {
    fakeSupabase({
      list_blocks: () => ({ blocks }),
      set_block: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await render(<BlockedScreen onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Sluta tysta Kim' }));
    expect(screen.getByText('Kim')).toBeOnTheScreen();
    expect(useToasts.getState().current?.tone).toBe('error');
  });

  it('ignores a late unblock result after the list reloaded into an error', async () => {
    let resolveSet: (v: unknown) => void = () => undefined;
    let fail = false;
    fakeSupabase({
      list_blocks: () => {
        if (fail) throw rpcFailure('rate_limited');
        return { blocks };
      },
      set_block: () => new Promise((r) => (resolveSet = r)),
    });
    await render(<BlockedScreen onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Sluta tysta Kim' }));
    expect(screen.getByText('Kim')).toBeOnTheScreen();
    fail = true;
    await act(async () => resolveSet({ ok: true }));
    expect(useToasts.getState().current?.tone).toBe('success');
  });

  it('chooses the game country apart from the language (BJ-358)', async () => {
    await renderSettings().done;
    expect(screen.getByRole('radio', { name: '🇸🇪 Sverige' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: '🇷🇴 Rumänien' }));
    expect(useSettings.getState()).toMatchObject({ gameLanguage: 'ro', language: 'sv' });
    expect(useCountryNotice.getState().shown).toBe('ro');
  });

  it('turns the friends leaderboard on and off, off by default (BJ-349)', async () => {
    await renderSettings().done;
    const toggle = screen.getByRole('switch', { name: 'Vänlista i dagens utmaning' });
    expect(toggle).not.toBeChecked();
    await fireEvent(toggle, 'valueChange', true);
    expect(useSettings.getState().friendsLeaderboard).toBe(true);
    await fireEvent(toggle, 'valueChange', false);
    expect(useSettings.getState().friendsLeaderboard).toBe(false);
  });
});
