import { Camera } from 'expo-camera';
import { Text } from 'react-native';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { analytics } from '../../src/analytics';
import JoinRoute from '../../app/join';
import { useToasts } from '../../src/components/Toast';
import { useConnectivity } from '../../src/stores/connectivity';
import { useRoom } from '../../src/stores/room';
import { ROOM_ID, stateSnapshot } from '../room';
import { fakeSupabase, resetStores, rpcFailure } from '../utils';

const LOBBY = stateSnapshot('LOBBY', { round: null });

function RoomStub() {
  return <Text>room</Text>;
}

let trackSpy: jest.SpyInstance;

async function open(
  joinRoom: (p: { code: string; password?: string }) => unknown,
  initialUrl = '/join',
) {
  const fake = fakeSupabase({
    join_room: (p) => joinRoom(p as { code: string; password?: string }),
  });
  await renderRouter(
    { index: RoomStub, join: JoinRoute, 'room/[id]/index': RoomStub },
    { initialUrl },
  );
  await screen.findByRole('header', { name: 'Gå med' });
  return fake;
}

const codeField = () => screen.getByLabelText('Rumskod');
const joinButton = () => screen.getAllByRole('button', { name: 'Gå med' })[0] as never;
const typeCode = (text: string) => fireEvent.changeText(codeField(), text);

beforeEach(() => {
  trackSpy = jest.spyOn(analytics, 'track');
});

afterEach(() => {
  trackSpy.mockRestore();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
  resetStores();
  jest.mocked(Camera.requestCameraPermissionsAsync).mockClear();
});

describe('Join (BJ-157)', () => {
  it('upper-cases the code, rejects look-alikes and enables Gå med at 6', async () => {
    await open(() => LOBBY);
    expect(screen.getByText('Koden har 6 tecken.')).toBeOnTheScreen();
    expect(joinButton()).toBeDisabled();
    await typeCode('kx0');
    expect(codeField().props.value).toBe('KX');
    expect(screen.getByTestId('code-error')).toHaveTextContent(
      '⚠ Koden innehåller tecken som inte används.',
    );
    await typeCode('kx7p2m');
    expect(codeField().props.value).toBe('KX7P2M');
    expect(codeField().props.accessibilityValue).toEqual({ text: 'K X 7 P 2 M' });
    expect(screen.queryByTestId('code-error')).toBeNull();
    expect(joinButton()).toBeEnabled();
  });

  it('accepts a pasted invite link', async () => {
    await open(() => LOBBY);
    await typeCode('https://tudorgrigoriu90.github.io/Bokstavsjakt/r/KX7P2M');
    expect(codeField().props.value).toBe('KX7P2M');
  });

  it('joins, stores the snapshot, tracks the source and opens the room', async () => {
    const { rpc } = await open(() => LOBBY);
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(rpc).toHaveBeenCalledWith('join_room', { p: { code: 'KX7P2M' } });
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(screen).toHavePathname(`/room/${ROOM_ID}`);
    expect(useRoom.getState().data?.snapshot.room.state).toBe('LOBBY');
    expect(trackSpy).toHaveBeenCalledWith('room_joined', { source: 'code' });
    expect(useToasts.getState().current).toBeNull();
  });

  it('submits from the keyboard', async () => {
    const { rpc } = await open(() => LOBBY);
    await typeCode('KX7P2M');
    await fireEvent(codeField(), 'submitEditing');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('room')).toBeOnTheScreen();
  });

  it('tells a late joiner they play from the next round (FR-026)', async () => {
    await open(() => stateSnapshot('ANSWERING'));
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(useToasts.getState().current?.text).toBe('Du är med från nästa omgång.');
  });

  it('asks for the password and explains a wrong one', async () => {
    const { rpc } = await open((p) => {
      if (p.password === undefined) throw rpcFailure('password_required');
      if (p.password !== 'hemlis') throw rpcFailure('wrong_password');
      return LOBBY;
    });
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    const sheet = await screen.findByTestId('password-sheet');
    expect(
      within(sheet).getByRole('header', { name: 'Rummet har ett lösenord' }),
    ).toBeOnTheScreen();
    const field = within(sheet).getByTestId('join-password');
    expect(within(sheet).getByRole('button', { name: 'Gå med' })).toBeDisabled();
    await fireEvent.changeText(field, 'fel');
    expect(within(sheet).getByRole('button', { name: 'Gå med' })).toBeDisabled();
    await fireEvent.changeText(within(sheet).getByTestId('join-password'), 'fellösen');
    expect(field.props.secureTextEntry).toBe(true);
    await fireEvent.press(within(sheet).getByRole('link', { name: 'Visa lösenord' }));
    expect(within(sheet).getByTestId('join-password').props.secureTextEntry).toBe(false);
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Gå med' }));
    expect(await within(sheet).findByText(/Fel lösenord\. Försök igen\./)).toBeOnTheScreen();
    expect(within(sheet).getByTestId('join-password').props.value).toBe('');
    await fireEvent.changeText(within(sheet).getByTestId('join-password'), 'hemlis');
    expect(within(sheet).queryByText(/Fel lösenord\. Försök igen\./)).toBeNull();
    await fireEvent(within(sheet).getByTestId('join-password'), 'submitEditing');
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(rpc).toHaveBeenLastCalledWith('join_room', {
      p: { code: 'KX7P2M', password: 'hemlis' },
    });
  });

  it('closes the password sheet without joining', async () => {
    await open(() => {
      throw rpcFailure('password_required');
    });
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    const sheet = await screen.findByTestId('password-sheet');
    await fireEvent(within(sheet).getByTestId('join-password'), 'submitEditing');
    await fireEvent.press(
      screen.getByTestId('password-sheet-scrim', { includeHiddenElements: true }),
    );
    expect(screen.queryByTestId('password-sheet')).toBeNull();
    expect(screen).toHavePathname('/join');
  });

  it('shows an unknown code inline', async () => {
    await open(() => {
      throw rpcFailure('room_not_found');
    });
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(await screen.findByTestId('code-error')).toHaveTextContent(
      '⚠ Vi hittar inget rum med den koden.',
    );
    await typeCode('KX7P2');
    expect(screen.queryByTestId('code-error')).toBeNull();
  });

  it.each([
    ['room_full', '{"maxPlayers":10}', 'Rummet är fullt', 'Alla 10 platser är upptagna.'],
    ['room_full', null, 'Rummet är fullt', 'Alla platser är upptagna.'],
    ['room_closed', null, 'Rummet är stängt', /Värden har stängt rummet/],
    ['kicked', null, 'Du har tagits bort från rummet', 'Du kan gå med igen om en stund.'],
    [
      'kicked',
      '{"until":"garbage"}',
      'Du har tagits bort från rummet',
      'Du kan gå med igen om en stund.',
    ],
    ['blocked', null, 'Du kan inte gå med i det här rummet', /Prova ett annat rum/],
    ['banned', null, 'Ditt konto är avstängt', /Du kan inte skapa eller gå med i rum\./],
    [
      'banned',
      '{"until":"2026-12-24T12:00:00Z"}',
      'Ditt konto är avstängt',
      /Du kan inte skapa eller gå med i rum till .*24/,
    ],
  ])('shows the full-screen state for %s (detail %s)', async (code, detail, title, body) => {
    await open(() => {
      throw rpcFailure(code, detail);
    });
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(await screen.findByRole('header', { name: title })).toBeOnTheScreen();
    expect(screen.getByText(body)).toBeOnTheScreen();
  });

  it('counts the minutes of a 10-minute kick', async () => {
    const until = new Date(Date.now() + 9.5 * 60_000).toISOString();
    await open(() => {
      throw rpcFailure('kicked', JSON.stringify({ until }));
    });
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(await screen.findByText('Du kan gå med igen om 10 minuter.')).toBeOnTheScreen();
  });

  it('shows rate limits and other errors as a snackbar', async () => {
    await open(() => {
      throw rpcFailure('rate_limited');
    });
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(useToasts.getState().current?.text).toBe(
      'Lugn i stormen! Vänta en stund och försök igen.',
    );
    expect(screen).toHavePathname('/join');
  });

  it('disables joining offline', async () => {
    await open(() => LOBBY);
    await act(() => useConnectivity.setState({ online: false }));
    await typeCode('KX7P2M');
    expect(screen.getByText('Ingen anslutning. Öva själv fungerar ändå.')).toBeOnTheScreen();
    expect(joinButton()).toBeDisabled();
    await fireEvent(codeField(), 'submitEditing');
    expect(screen).toHavePathname('/join');
  });

  it('pre-fills ?code= from the route', async () => {
    await open(() => LOBBY, '/join?code=kx7p2m');
    expect(codeField().props.value).toBe('KX7P2M');
  });
});

describe('QR scan (BJ-157)', () => {
  it('asks for the camera only when tapped and joins from a scanned invite', async () => {
    const { rpc } = await open(() => LOBBY);
    expect(Camera.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Skanna QR-kod' }));
    expect(Camera.requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    const camera = await screen.findByTestId('qr-camera', { includeHiddenElements: true });
    expect(screen.getByText('Rikta kameran mot QR-koden i värdens telefon.')).toBeOnTheScreen();
    await fireEvent(camera, 'barcodeScanned', { data: 'https://example.com/hello' });
    expect(screen.getByTestId('qr-invalid')).toHaveTextContent('Det där är ingen rumskod.');
    await fireEvent(camera, 'barcodeScanned', { data: 'bokstavsjakt://r/KX7P2M' });
    expect(rpc).toHaveBeenCalledWith('join_room', { p: { code: 'KX7P2M' } });
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(trackSpy).toHaveBeenCalledWith('room_joined', { source: 'qr' });
  });

  it('ignores repeated scans while joining', async () => {
    const { rpc } = await open(() => new Promise(() => undefined));
    await fireEvent.press(screen.getByRole('button', { name: 'Skanna QR-kod' }));
    const camera = await screen.findByTestId('qr-camera', { includeHiddenElements: true });
    await fireEvent(camera, 'barcodeScanned', { data: 'KX7P2M' });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('falls back to typing when the camera is denied', async () => {
    jest
      .mocked(Camera.requestCameraPermissionsAsync)
      .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
    await open(() => LOBBY);
    await fireEvent.press(screen.getByRole('button', { name: 'Skanna QR-kod' }));
    expect(
      await screen.findByText('Kameran är avstängd för appen. Skriv koden i stället.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('qr-camera', { includeHiddenElements: true })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Skriv koden i stället' }));
    expect(screen.getByRole('button', { name: 'Skanna QR-kod' })).toBeOnTheScreen();
  });

  it('treats a failing permission request as denied', async () => {
    jest.mocked(Camera.requestCameraPermissionsAsync).mockRejectedValueOnce(new Error('no camera'));
    await open(() => LOBBY);
    await fireEvent.press(screen.getByRole('button', { name: 'Skanna QR-kod' }));
    expect(
      await screen.findByText('Kameran är avstängd för appen. Skriv koden i stället.'),
    ).toBeOnTheScreen();
  });

  it('keeps a scanned code without joining while offline', async () => {
    const { rpc } = await open(() => LOBBY);
    await act(() => useConnectivity.setState({ online: false }));
    await fireEvent.press(screen.getByRole('button', { name: 'Skanna QR-kod' }));
    const camera = await screen.findByTestId('qr-camera', { includeHiddenElements: true });
    await fireEvent(camera, 'barcodeScanned', { data: 'KX7P2M' });
    expect(codeField().props.value).toBe('KX7P2M');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('tells the player when the room is from another country (BJ-359)', async () => {
    const base = stateSnapshot('LOBBY', { round: null });
    await open(() => ({
      ...base,
      room: { ...base.room, settings: { ...base.room.settings, language: 'ro' } },
    }));
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(useToasts.getState().current?.text).toBe('Rummet spelas i Rumänien.');
  });

  it('says nothing for a room in the game country', async () => {
    await open(() => stateSnapshot('LOBBY', { round: null }));
    await typeCode('KX7P2M');
    await fireEvent.press(joinButton());
    expect(await screen.findByText('room')).toBeOnTheScreen();
    expect(useToasts.getState().current).toBeNull();
  });
});
