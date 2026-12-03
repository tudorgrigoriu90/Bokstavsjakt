import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { resetStores } from '../../../test/utils';
import { useAnalyticsId } from '../../stores/analyticsId';
import { useSettings } from '../../stores/settings';
import { ConsentSheet } from './ConsentSheet';

afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('ConsentSheet (BJ-136)', () => {
  it('sends nothing before a choice and offers two equal-weight answers', async () => {
    await render(<ConsentSheet visible onAnswered={jest.fn()} />);
    expect(
      screen.getByRole('header', { name: 'Får vi lära oss av hur appen används?' }),
    ).toBeOnTheScreen();
    expect(useSettings.getState().analyticsConsent).toBeNull();
    expect(useAnalyticsId.getState().id).toBeNull();
    const yes = screen.getByTestId('consent-accept-face');
    const no = screen.getByTestId('consent-decline-face');
    expect(yes.props.style).toEqual(no.props.style);
  });

  it.each([
    ['Ja, gärna', true],
    ['Nej tack', false],
  ])('"%s" stores consent=%s', async (label, granted) => {
    const onAnswered = jest.fn();
    await render(<ConsentSheet visible onAnswered={onAnswered} />);
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(useSettings.getState().analyticsConsent).toBe(granted);
    expect(useAnalyticsId.getState().id !== null).toBe(granted);
    expect(onAnswered).toHaveBeenCalledWith(granted);
  });

  it('treats dismissing as declining', async () => {
    const onAnswered = jest.fn();
    await render(<ConsentSheet visible onAnswered={onAnswered} />);
    await fireEvent.press(
      screen.getByTestId('consent-sheet-scrim', { includeHiddenElements: true }),
    );
    expect(useSettings.getState().analyticsConsent).toBe(false);
    expect(onAnswered).toHaveBeenCalledWith(false);
  });

  it('opens the privacy policy', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<ConsentSheet visible onAnswered={jest.fn()} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Läs mer' }));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/integritet$/));
  });
});
