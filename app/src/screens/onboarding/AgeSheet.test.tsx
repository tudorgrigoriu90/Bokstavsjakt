import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { Sheet } from '../../components/Sheet';
import { useToasts } from '../../components/Toast';
import { isAgeConfirmed, useAgeConfirmed, useSession } from '../../stores/session';
import { AgeSheet } from './AgeSheet';

afterEach(() => {
  resetStores();
  useToasts.setState({ current: null });
});

describe('AgeSheet (BJ-135)', () => {
  it.each([
    ['Jag är 13 år eller äldre', true],
    ['Jag är yngre än 13', false],
  ])('"%s" stores ageConfirmed=%s via update_profile', async (label, value) => {
    const onAnswered = jest.fn();
    const fake = fakeSupabase({ update_profile: (p) => testProfile(p as object) });
    await render(<AgeSheet visible onAnswered={onAnswered} />);
    expect(screen.getByRole('header', { name: 'Hur gammal är du?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(fake.rpc).toHaveBeenCalledWith('update_profile', { p: { ageConfirmed: value } });
    expect(onAnswered).toHaveBeenCalledWith(value);
    expect(isAgeConfirmed(useSession.getState())).toBe(value);
  });

  it('keeps the sheet and shows a snackbar when saving fails', async () => {
    const onAnswered = jest.fn();
    fakeSupabase({
      update_profile: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await render(<AgeSheet visible onAnswered={onAnswered} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är yngre än 13' }));
    expect(onAnswered).not.toHaveBeenCalled();
    expect(useToasts.getState().current?.text).toBe(
      'Lugn i stormen! Vänta en stund och försök igen.',
    );
  });

  it('treats a non-API failure as unknown', async () => {
    const fake = fakeSupabase();
    fake.rpc.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await render(<AgeSheet visible onAnswered={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Jag är 13 år eller äldre' }));
    expect(useToasts.getState().current?.text).toBe('Något gick fel. Försök igen.');
  });

  it('can be dismissed when Settings allows it', async () => {
    const onDismiss = jest.fn();
    await render(<AgeSheet visible onAnswered={jest.fn()} onDismiss={onDismiss} />);
    await fireEvent.press(screen.getByTestId('age-sheet-scrim', { includeHiddenElements: true }));
    expect(onDismiss).toHaveBeenCalled();
  });
});

describe('age gate selectors', () => {
  it('treats an unknown or unconfirmed profile as under 13', async () => {
    expect(isAgeConfirmed({ profile: null })).toBe(false);
    expect(isAgeConfirmed({ profile: testProfile({ ageConfirmed: false }) })).toBe(false);
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
    const { result } = await renderHook(() => useAgeConfirmed());
    expect(result.current).toBe(true);
  });
});

describe('Sheet', () => {
  it('is not dismissable without onDismiss and renders nothing when hidden', async () => {
    await render(
      <Sheet visible title="Rubrik" testID="s">
        {null}
      </Sheet>,
    );
    expect(screen.getByRole('header', { name: 'Rubrik' })).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
    await render(<Sheet visible={false} title="Dold" />);
    expect(screen.queryByText('Dold')).toBeNull();
  });
});
