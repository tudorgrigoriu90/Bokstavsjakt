import { fireEvent, render, screen } from '@testing-library/react-native';

import { resetStores } from '../../../test/utils';
import { useSettings } from '../../stores/settings';
import { IntroScreen } from './IntroScreen';
import { LanguageScreen } from './LanguageScreen';

afterEach(resetStores);

describe('LanguageScreen (BJ-351)', () => {
  it('offers Svenska and Română, switches the screen at once and continues', async () => {
    const onDone = jest.fn();
    await render(<LanguageScreen onDone={onDone} suggested={null} />);
    expect(screen.getByRole('header', { name: 'Välj språk' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Svenska' })).toBeSelected();
    expect(screen.queryByRole('radio', { name: 'English' })).toBeNull();
    // A flag beside each language (BJ-362).
    expect(screen.getByText('🇸🇪', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('🇷🇴', { includeHiddenElements: true })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('radio', { name: 'Română' }));
    expect(useSettings.getState().language).toBe('ro');
    // The first choice also picks the game country (BJ-358); no notice yet.
    expect(useSettings.getState().gameLanguage).toBe('ro');
    expect(screen.getByRole('header', { name: 'Alege limba' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Română' })).toBeSelected();
    await fireEvent.press(screen.getByRole('radio', { name: 'Svenska' }));
    expect(useSettings.getState().gameLanguage).toBe('sv');
    await fireEvent.press(screen.getByRole('radio', { name: 'Română' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Continuă' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("suggests the phone's language when the app offers it", async () => {
    await render(<LanguageScreen onDone={jest.fn()} suggested="ro" />);
    expect(useSettings.getState().language).toBe('ro');
    expect(screen.getByRole('header', { name: 'Alege limba' })).toBeOnTheScreen();
  });

  it('the intro then tells about the languages, in Romanian', async () => {
    useSettings.setState({ language: 'ro' });
    await render(<IntroScreen onDone={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'O literă. Opt categorii.' })).toBeOnTheScreen();
    expect(screen.getByText(/Joacă în Suedia sau în România/)).toBeOnTheScreen();
  });
});
