import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Text } from 'react-native';

import AboutRoute from '../../app/settings/about';
import HowToPlayRoute from '../../app/settings/how-to-play';
import LicensesRoute from '../../app/settings/licenses';

function Stub() {
  return <Text>stub</Text>;
}

describe('about routes', () => {
  it('goes from Om appen to Licenser and back', async () => {
    await renderRouter(
      {
        'settings/about': AboutRoute,
        'settings/licenses': LicensesRoute,
        'settings/how-to-play': HowToPlayRoute,
      },
      { initialUrl: '/settings/about' },
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Licenser' }));
    expect(screen).toHavePathname('/settings/licenses');
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/settings/about');
    await fireEvent.press(screen.getByRole('button', { name: 'Så spelar du' }));
    // BJ-484: the in-app explanation, not the intro again.
    expect(screen).toHavePathname('/settings/how-to-play');
    expect(screen.getByRole('header', { name: 'Ord i spelet' })).toBeOnTheScreen();
  });

  it('about back button pops the stack', async () => {
    await renderRouter({ index: Stub, 'settings/about': AboutRoute }, { initialUrl: '/' });
    await act(() => router.push('/settings/about'));
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/');
  });
});
