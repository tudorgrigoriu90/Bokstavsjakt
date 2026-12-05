import { AVATARS } from '@bokstavsjakt/content';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { useToasts } from '../../components/Toast';
import { cleanNickname, isValidNickname, nicknameLength } from '../../lib/nickname';
import { useSession } from '../../stores/session';
import { ProfileScreen } from './ProfileScreen';

afterEach(() => {
  resetStores();
  useToasts.setState({ current: null });
});

const continueButton = () => screen.getByRole('button', { name: 'Fortsätt' });

describe('ProfileScreen (BJ-134)', () => {
  it('enables Fortsätt only for a 2–16 character nickname and shows a live counter', async () => {
    await render(<ProfileScreen onDone={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Vem är du?' })).toBeOnTheScreen();
    expect(continueButton()).toBeDisabled();
    const field = screen.getByLabelText('Smeknamn');
    await fireEvent.changeText(field, 'Å');
    expect(screen.getByText('1/16')).toBeOnTheScreen();
    expect(continueButton()).toBeDisabled();
    await fireEvent(field, 'blur');
    expect(screen.getByText(/Smeknamnet måste vara 2–16 tecken/)).toBeOnTheScreen();
    await fireEvent.changeText(field, 'Åsa');
    expect(screen.getByText('3/16')).toBeOnTheScreen();
    expect(continueButton()).toBeEnabled();
    await fireEvent.changeText(field, '   ');
    expect(continueButton()).toBeDisabled();
  });

  it('shows ≥ 24 avatars as radios and announces the selection', async () => {
    await render(<ProfileScreen onDone={jest.fn()} />);
    expect(screen.getByTestId('avatar-picker').props.accessibilityLabel).toBe('Välj figur');
    const radios = screen.getAllByRole('radio');
    expect(radios.length).toBeGreaterThanOrEqual(24);
    expect(radios[0]).toBeChecked();
    const second = AVATARS[1];
    const label = `Figur 2: ${second?.label.sv ?? ''}`;
    await fireEvent.press(screen.getByRole('radio', { name: label }));
    expect(screen.getByRole('radio', { name: label })).toBeChecked();
    expect(radios[0]).not.toBeChecked();
  });

  it('saves nickname and avatar, updates the session and continues', async () => {
    const onDone = jest.fn();
    const fake = fakeSupabase({
      update_profile: (p) => testProfile(p as object),
    });
    await render(<ProfileScreen onDone={onDone} />);
    await fireEvent.changeText(screen.getByLabelText('Smeknamn'), '  Åsa  B ');
    await fireEvent.press(screen.getByRole('radio', { name: /^Figur 3:/ }));
    await fireEvent.press(continueButton());
    expect(fake.rpc).toHaveBeenCalledWith('update_profile', {
      p: { nickname: 'Åsa B', avatar: AVATARS[2]?.id },
    });
    expect(onDone).toHaveBeenCalled();
    expect(useSession.getState().profile?.nickname).toBe('Åsa B');
  });

  it.each([
    ['invalid_nickname', 'Smeknamnet måste vara 2–16 tecken.'],
    ['profanity', 'Det ordet går inte att använda. Välj ett annat.'],
  ])('shows the server error %s in friendly Swedish under the field', async (code, text) => {
    const onDone = jest.fn();
    fakeSupabase({
      update_profile: () => {
        throw rpcFailure(code);
      },
    });
    await render(<ProfileScreen onDone={onDone} />);
    await fireEvent.changeText(screen.getByLabelText('Smeknamn'), 'Fulord');
    await fireEvent.press(continueButton());
    expect(screen.getByText(new RegExp(text))).toBeOnTheScreen();
    expect(onDone).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Smeknamn'), 'Snällt');
    expect(screen.queryByText(new RegExp(text))).toBeNull();
  });

  it('shows other failures as a snackbar', async () => {
    const fake = fakeSupabase();
    fake.rpc.mockRejectedValueOnce(new TypeError('Network request failed'));
    await render(<ProfileScreen onDone={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText('Smeknamn'), 'Åsa');
    await fireEvent.press(continueButton());
    expect(useToasts.getState().current?.text).toBe('Ingen anslutning. Vi försöker igen…');
  });

  it('treats a non-API throw as unknown', async () => {
    const fake = fakeSupabase({ update_profile: () => testProfile() });
    fake.rpc.mockImplementationOnce(() => {
      throw new ApiLikeError();
    });
    await render(<ProfileScreen onDone={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText('Smeknamn'), 'Åsa');
    await fireEvent.press(continueButton());
    expect(useToasts.getState().current?.tone).toBe('error');
  });

  it('prefills an existing profile', async () => {
    await act(() =>
      useSession.setState({
        profile: testProfile({ nickname: 'Alex', avatar: AVATARS[4]?.id ?? null }),
      }),
    );
    await render(<ProfileScreen onDone={jest.fn()} />);
    expect(screen.getByLabelText('Smeknamn').props.value).toBe('Alex');
    expect(screen.getByRole('radio', { name: /^Figur 5:/ })).toBeChecked();
  });

  it('edit mode (BJ-271): own title, Spara and a back button', async () => {
    await act(() => useSession.setState({ profile: testProfile({ nickname: 'Alex' }) }));
    const onBack = jest.fn();
    await render(<ProfileScreen mode="edit" onDone={jest.fn()} onBack={onBack} />);
    expect(screen.getByText('Ändra namn och figur')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Spara' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });
});

class ApiLikeError extends Error {}

describe('nickname rules', () => {
  it('counts code points after trimming and collapsing', () => {
    expect(cleanNickname('  Åsa   B ')).toBe('Åsa B');
    expect(nicknameLength('Öö')).toBe(2);
    expect(isValidNickname('Ö')).toBe(false);
    expect(isValidNickname('Öland')).toBe(true);
    expect(isValidNickname('x'.repeat(17))).toBe(false);
  });
});
