import { fireEvent, render, screen } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { resetStores } from '../../../test/utils';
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
