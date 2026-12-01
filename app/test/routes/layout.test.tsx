import { renderRouter, screen } from 'expo-router/testing-library';

import RootLayout from '../../app/_layout';
import Home from '../../app/index';

describe('root layout', () => {
  it('renders the home route', async () => {
    await renderRouter({ _layout: RootLayout, index: Home }, { initialUrl: '/' });
    expect(await screen.findByRole('header')).toBeOnTheScreen();
  });
});
