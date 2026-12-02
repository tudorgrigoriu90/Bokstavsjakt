import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Button } from './Button';
import { LetterTile } from './LetterTile';
import { StateScreen } from './StateScreen';

describe('StateScreen', () => {
  it('shows title, body, note, icon and both actions', async () => {
    const primary = jest.fn();
    const secondary = jest.fn();
    await render(
      <StateScreen
        title="Rummet är fullt"
        body="Alla 10 platser är upptagna."
        note="Med Pro: upp till 50."
        icon={<Text>✿</Text>}
        primary={{ label: 'Till startsidan', onPress: primary }}
        secondary={{ label: 'Försök igen', onPress: secondary }}
      />,
    );
    expect(screen.getByRole('header', { name: 'Rummet är fullt' })).toBeOnTheScreen();
    expect(screen.getByText('Med Pro: upp till 50.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Till startsidan' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(primary).toHaveBeenCalled();
    expect(secondary).toHaveBeenCalled();
  });

  it('works with only a title, or only a secondary action', async () => {
    await render(<StateScreen title="Tomt" />);
    expect(screen.queryByRole('button')).toBeNull();
    await render(<StateScreen title="Tomt" secondary={{ label: 'Stäng', onPress: jest.fn() }} />);
    expect(screen.getByRole('button', { name: 'Stäng' })).toBeOnTheScreen();
  });
});

describe('LetterTile defaults', () => {
  it('renders the md size without test ids', async () => {
    await render(<LetterTile letter="A" accessibilityLabel="Bokstaven A" />);
    expect(screen.getByLabelText('Bokstaven A')).toBeOnTheScreen();
  });
});

describe('Button extras', () => {
  it('shows an icon', async () => {
    await render(<Button label="Dela" icon={<Text>↗</Text>} onPress={jest.fn()} />);
    expect(screen.getByText('↗')).toBeOnTheScreen();
  });
});
