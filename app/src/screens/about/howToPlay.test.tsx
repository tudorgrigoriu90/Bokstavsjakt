import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { resetStores } from '../../../test/utils';
import { HowToPlayScreen } from './HowToPlayScreen';

afterEach(resetStores);

describe('How to play (BJ-484)', () => {
  it('explains the rules, the points and the ways to play', async () => {
    await render(<HowToPlayScreen onBack={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Så spelar du' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Spelet' })).toBeOnTheScreen();
    expect(screen.getByText(/Den som blir klar först trycker STOPP/)).toBeOnTheScreen();
    expect(screen.getByText(/Unikt svar: 10 p/)).toBeOnTheScreen();
    expect(screen.getByText(/själv mot klockan, eller mot datorn/)).toBeOnTheScreen();
    expect(screen.getByText(/från 2 spelare/)).toBeOnTheScreen();
  });

  it('explains the words the game uses', async () => {
    await render(<HowToPlayScreen onBack={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Ord i spelet' })).toBeOnTheScreen();
    expect(within(screen.getByTestId('term-round')).getByText('Omgång')).toBeOnTheScreen();
    expect(within(screen.getByTestId('term-streak')).getByText('Svit')).toBeOnTheScreen();
    expect(within(screen.getByTestId('term-layout')).getByText('Lista / Kort')).toBeOnTheScreen();
  });

  it('goes back', async () => {
    const onBack = jest.fn();
    await render(<HowToPlayScreen onBack={onBack} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });
});
