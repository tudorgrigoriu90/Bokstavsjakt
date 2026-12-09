import { fireEvent, render, screen } from '@testing-library/react-native';

import { resetStores } from '../../../test/utils';
import { useSettings } from '../../stores/settings';
import { IntroScreen } from './IntroScreen';
import { LanguageScreen } from './LanguageScreen';

afterEach(resetStores);

describe('LanguageScreen (BJ-351, BJ-362)', () => {
  it('is in English with a flag next to each language, so anyone can find theirs', async () => {
    const onDone = jest.fn();
    await render(<LanguageScreen onDone={onDone} suggested={null} />);
    expect(screen.getByRole('header', { name: 'Choose your language' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Svenska, Swedish' })).toBeSelected();
    expect(screen.queryByRole('radio', { name: /English/ })).toBeNull();
    expect(screen.getByText('🇸🇪', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('🇷🇴', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('Romanian')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('radio', { name: 'Română, Romanian' }));
    expect(useSettings.getState().language).toBe('ro');
    // The first choice also picks the game country (BJ-358); no notice yet.
    expect(useSettings.getState().gameLanguage).toBe('ro');
    // The screen itself stays in English; the rest of the app follows the choice.
    expect(screen.getByRole('header', { name: 'Choose your language' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Română, Romanian' })).toBeSelected();
    await fireEvent.press(screen.getByRole('radio', { name: 'Svenska, Swedish' }));
    expect(useSettings.getState().gameLanguage).toBe('sv');
    await fireEvent.press(screen.getByRole('radio', { name: 'Română, Romanian' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("suggests the phone's language when the app offers it", async () => {
    await render(<LanguageScreen onDone={jest.fn()} suggested="ro" />);
    expect(useSettings.getState().language).toBe('ro');
    expect(screen.getByRole('radio', { name: 'Română, Romanian' })).toBeSelected();
  });

  it('the intro then tells about the languages, in Romanian', async () => {
    useSettings.setState({ language: 'ro' });
    await render(<IntroScreen onDone={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'O literă. Opt categorii.' })).toBeOnTheScreen();
    expect(screen.getByText(/Joacă în Suedia sau în România/)).toBeOnTheScreen();
  });
});
