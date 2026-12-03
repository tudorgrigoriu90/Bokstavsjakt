import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { useSession } from '../../stores/session';
import { SessionGate } from './SessionGate';

afterEach(resetStores);

const App = () => (
  <SessionGate>
    <Text>Startsidan</Text>
  </SessionGate>
);

describe('SessionGate', () => {
  it('signs in silently and shows the app', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    await render(<App />);
    expect(await screen.findByText('Startsidan')).toBeOnTheScreen();
    expect(fake.auth.signInAnonymously).toHaveBeenCalled();
  });

  it('shows the connecting state while signing in', async () => {
    fakeSupabase({ ensure_profile: () => new Promise(() => undefined) });
    await render(<App />);
    expect(screen.getByLabelText('Ansluter…')).toBeOnTheScreen();
  });

  it('shows the offline state and retries on demand', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    fake.auth.getSession.mockRejectedValueOnce(new TypeError('Network request failed'));
    await render(<App />);
    expect(await screen.findByRole('header', { name: 'Ingen anslutning' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Startsidan')).toBeOnTheScreen();
  });

  it('lets an offline cold start practise solo and come back (BJ-332)', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    fake.auth.getSession.mockRejectedValue(new TypeError('Network request failed'));
    await render(<App />);
    await screen.findByRole('header', { name: 'Ingen anslutning' });
    await fireEvent.press(screen.getByRole('button', { name: 'Öva själv' }));
    expect(screen.getByRole('header', { name: 'Öva själv' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen.getByRole('header', { name: 'Ingen anslutning' })).toBeOnTheScreen();
  });

  it('shows a friendly error state', async () => {
    fakeSupabase({
      ensure_profile: () => {
        throw rpcFailure('banned');
      },
    });
    await render(<App />);
    expect(await screen.findByRole('header', { name: 'Något gick fel' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(useSession.getState().attempt).toBe(2);
  });

  it('does not bootstrap twice when already ready', async () => {
    const fake = fakeSupabase({ ensure_profile: () => testProfile() });
    useSession.setState({ status: 'ready' });
    await render(<App />);
    expect(screen.getByText('Startsidan')).toBeOnTheScreen();
    expect(fake.rpc).not.toHaveBeenCalled();
  });
});
