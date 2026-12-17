import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, TextInput } from 'react-native';

import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { RAIL_PITCH } from '@/screens/round/CategoryDeck';

import { TimedAnswerScreen } from './TimedAnswerScreen';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

afterEach(resetStores);

const fields = [
  { key: 'a', label: 'Stad' },
  { key: 'b', label: 'Djur' },
  { key: 'c', label: 'Land' },
];

describe('TimedAnswerScreen "Nästa fält" (BJ-451)', () => {
  it('jumps to the next empty field next to Klar, and is off when all are filled', async () => {
    const focused: string[] = [];
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(function (this: unknown) {
      const { props } = this as { props: { accessibilityLabel?: string } };
      focused.push(String(props.accessibilityLabel));
    });
    await render(
      <TimedAnswerScreen
        title="Solo"
        finishLabel="Klar"
        letter="S"
        fields={fields}
        seconds={60}
        initialAnswers={['', 'Säl', '']}
        onFinish={jest.fn()}
        onQuit={jest.fn()}
        now={() => 0}
      />,
    );
    const next = () => screen.getByRole('button', { name: 'Nästa fält' });
    expect(screen.getByRole('button', { name: 'Klar' })).toBeOnTheScreen();
    await fireEvent.press(next());
    expect(focused.at(-1)).toMatch(/^Stad/u);
    await fireEvent(screen.getByLabelText(/^Stad/u), 'focus');
    await fireEvent.press(next());
    expect(focused.at(-1)).toMatch(/^Land/u);
    await fireEvent(screen.getByLabelText(/^Land/u), 'submitEditing');
    await fireEvent.changeText(screen.getByLabelText(/^Stad/u), 'Sala');
    await fireEvent.changeText(screen.getByLabelText(/^Land/u), 'Spanien');
    expect(next()).toBeDisabled();
  });
});

const railAt = (slot: number) => ({ nativeEvent: { locationY: slot * RAIL_PITCH + 4 } });

describe('TimedAnswerScreen in the cards layout (BJ-463)', () => {
  it('shows one category at a time; "Nästa" walks the empty ones and Klar sends everything', async () => {
    useSettings.setState({ answerLayout: 'cards' });
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    const blur = jest.spyOn(TextInput.prototype, 'blur').mockImplementation(() => undefined);
    blur.mockClear();
    const onFinish = jest.fn();
    await render(
      <TimedAnswerScreen
        title="Solo"
        finishLabel="Klar"
        letter="S"
        fields={fields}
        seconds={60}
        initialAnswers={['', 'Säl', '']}
        onFinish={onFinish}
        onQuit={jest.fn()}
        now={() => 0}
      />,
    );
    const input = () => screen.getByLabelText(/, svar \d av 3$/u);
    expect(screen.getAllByLabelText(/, svar \d av 3$/u)).toHaveLength(1);
    expect(input().props.accessibilityLabel).toMatch(/^Stad/u);
    expect(input().props.autoFocus).toBe(true);
    expect(screen.getByTestId('deck-dot-1')).toHaveTextContent('✓');
    await fireEvent.changeText(input(), 'Sala');
    await fireEvent(input(), 'submitEditing');
    expect(input().props.accessibilityLabel).toMatch(/^Land/u);
    await fireEvent(screen.getByTestId('deck-rail'), 'responderGrant', railAt(0));
    await fireEvent(screen.getByTestId('deck-rail'), 'responderRelease', railAt(0));
    expect(input().props.value).toBe('Sala');
    expect(screen.queryByRole('button', { name: 'Nästa fält' })).toBeNull();
    const area = screen.getByTestId('deck-swipe');
    await fireEvent(area, 'touchStart', { nativeEvent: { pageX: 0, pageY: 400 } });
    await fireEvent(area, 'touchEnd', { nativeEvent: { pageX: 0, pageY: 200 } });
    await fireEvent(area, 'touchStart', { nativeEvent: { pageX: 0, pageY: 400 } });
    await fireEvent(area, 'touchEnd', { nativeEvent: { pageX: 0, pageY: 200 } });
    expect(input().props.accessibilityLabel).toMatch(/^Land/u);
    await fireEvent.changeText(input(), 'Spanien');
    await fireEvent(input(), 'submitEditing');
    // All filled: the keyboard closes and the review list opens (BJ-475).
    expect(blur).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Spanien')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Tillbaka till kategorierna' }));
    expect(onFinish).not.toHaveBeenCalled();
    // Klar shows the list first; the list sends.
    await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));
    expect(onFinish).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Klar, skicka' }));
    expect(onFinish).toHaveBeenCalledWith(['Sala', 'Säl', 'Spanien']);
  });

  it('the count of filled answers steps aside while the keyboard is open (BJ-487)', async () => {
    useSettings.setState({ answerLayout: 'cards' });
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    const handlers: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, h: () => void) => {
      handlers[event] = h;
      return { remove: jest.fn() };
    }) as unknown as typeof Keyboard.addListener);
    await render(
      <TimedAnswerScreen
        title="Solo"
        finishLabel="Klar"
        letter="S"
        fields={fields}
        seconds={60}
        onFinish={jest.fn()}
        onQuit={jest.fn()}
        now={() => 0}
      />,
    );
    expect(screen.getByTestId('solo-filled')).toBeOnTheScreen();
    await act(() => handlers.keyboardDidShow?.());
    expect(screen.queryByTestId('solo-filled')).toBeNull();
    expect(screen.getByRole('button', { name: 'Klar' })).toBeOnTheScreen();
  });

  it('a wrong first letter shakes once on "Nästa"; the next "Nästa" moves on (BJ-475)', async () => {
    useSettings.setState({ answerLayout: 'cards' });
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    await render(
      <TimedAnswerScreen
        title="Solo"
        finishLabel="Klar"
        letter="S"
        fields={fields}
        seconds={60}
        onFinish={jest.fn()}
        onQuit={jest.fn()}
        now={() => 0}
      />,
    );
    const input = () => screen.getByLabelText(/, svar \d av 3$/u);
    await fireEvent.changeText(input(), 'Malmö');
    await fireEvent(input(), 'submitEditing');
    expect(input().props.accessibilityLabel).toMatch(/^Stad/u);
    await fireEvent(input(), 'submitEditing');
    expect(input().props.accessibilityLabel).toMatch(/^Djur/u);
  });
});
