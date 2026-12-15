import { fireEvent, render, screen } from '@testing-library/react-native';

import { PROGRESS_DEFAULTS, useProgress } from '../../stores/progress';
import { useSettings } from '../../stores/settings';
import { resetStores } from '../../../test/utils';
import { LayoutTip } from './LayoutTip';

afterEach(resetStores);

describe('answer layout tip (BJ-483)', () => {
  it('stays hidden before the first finished game', async () => {
    await render(<LayoutTip blocked={false} />);
    expect(screen.queryByText('Visste du? Du kan skriva på två sätt')).toBeNull();
  });

  it('after the first game shows both layouts as cards with a picture each', async () => {
    useProgress.setState({ ...PROGRESS_DEFAULTS, gamesFinished: 1 });
    await render(<LayoutTip blocked={false} />);
    expect(
      screen.getByRole('header', { name: 'Visste du? Du kan skriva på två sätt' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Just nu: Lista.')).toBeOnTheScreen();
    expect(
      screen.getByTestId('layout-art-list', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByTestId('layout-art-cards', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Kort 1 av 2')).toBeOnTheScreen();
  });

  it('"Testa Kort" switches the layout and the tip never comes back', async () => {
    useProgress.setState({ ...PROGRESS_DEFAULTS, gamesFinished: 1 });
    await render(<LayoutTip blocked={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Testa Kort' }));
    expect(useSettings.getState().answerLayout).toBe('cards');
    expect(useProgress.getState().layoutTipShown).toBe(true);
    expect(screen.queryByTestId('layout-tip-cards')).toBeNull();
  });

  it('"Behåll Lista" keeps the layout', async () => {
    useProgress.setState({ ...PROGRESS_DEFAULTS, gamesFinished: 2 });
    await render(<LayoutTip blocked={false} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Behåll Lista' }));
    expect(useSettings.getState().answerLayout).toBe('list');
    expect(useProgress.getState().layoutTipShown).toBe(true);
  });

  it('offers the list to a player already on cards', async () => {
    useSettings.setState({ answerLayout: 'cards' });
    useProgress.setState({ ...PROGRESS_DEFAULTS, gamesFinished: 1 });
    await render(<LayoutTip blocked={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Testa Lista' }));
    expect(useSettings.getState().answerLayout).toBe('list');
  });

  it('waits while the Pro cards are open', async () => {
    useProgress.setState({ ...PROGRESS_DEFAULTS, gamesFinished: 1 });
    await render(<LayoutTip blocked />);
    expect(screen.queryByTestId('layout-tip-cards')).toBeNull();
    expect(useProgress.getState().layoutTipShown).toBe(false);
  });
});
