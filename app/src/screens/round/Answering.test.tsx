import type { StopRule } from '@bokstavsjakt/game-core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { AccessibilityInfo, TextInput } from 'react-native';

import { useToasts } from '@/components/Toast';
import { useAnswers } from '@/stores/answers';
import { useConnectivity } from '@/stores/connectivity';
import { useRoom } from '@/stores/room';
import { useSettings } from '@/stores/settings';
import { lightColors } from '@/theme/tokens';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { ROOM_ID, stateSnapshot } from '../../../test/room';
import { Answering } from './Answering';
import { RAIL_PITCH } from './CategoryDeck';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const NOW = Date.parse('2026-12-01T18:00:00.000Z');
const ROUND_ID = 'c2d3e4f5-a6b7-4c8d-9e0f-1a2b3c4d5e6f';

function answering(stopRule: StopRule = 'all_filled') {
  const base = stateSnapshot('ANSWERING');
  return stateSnapshot('ANSWERING', {
    room: { settings: { ...base.room.settings, stopRule } },
  });
}

async function show(stopRule: StopRule = 'all_filled', props: { editable?: boolean } = {}) {
  await render(<Answering snapshot={answering(stopRule)} clockOffsetMs={0} {...props} />);
}

const field = (n: number) => screen.getByLabelText(new RegExp(`, svar ${n} av 4$`));
const type = (n: number, text: string) => fireEvent.changeText(field(n), text);
const stop = () => screen.getByTestId('stop');

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => {
  jest.useRealTimers();
  useAnswers.getState().reset();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
  resetStores();
});

describe('Answering (BJ-174)', () => {
  it('shows one labelled input per category, the round and the server countdown', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Omgång 2/5' })).toBeOnTheScreen();
    expect(field(1)).toBeOnTheScreen();
    expect(screen.getByLabelText('Glass, svar 4 av 4')).toBeOnTheScreen();
    expect(screen.getByTestId('time-left')).toHaveTextContent('1:30');
    expect(screen.getByLabelText('90 sekunder kvar')).toBeOnTheScreen();
    expect(screen.getByText('0/4 ifyllda')).toBeOnTheScreen();
    expect(field(1).props.maxLength).toBe(40);
    expect(field(1).props.autoCorrect).toBe(false);
    expect(field(1).props.returnKeyType).toBe('next');
    expect(field(4).props.returnKeyType).toBe('done');
  });

  it('moves to the next field on "Nästa" and closes the keyboard on the last', async () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    const blur = jest.spyOn(TextInput.prototype, 'blur').mockImplementation(() => undefined);
    await show();
    await fireEvent(field(1), 'submitEditing');
    expect(focus).toHaveBeenCalledTimes(1);
    await fireEvent(field(4), 'submitEditing');
    expect(blur).toHaveBeenCalledTimes(1);
  });

  it('"Nästa fält" jumps to the next empty field and is off when all are filled (BJ-451)', async () => {
    const focused: string[] = [];
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(function (this: unknown) {
      const { props } = this as { props: { accessibilityLabel?: string } };
      focused.push(String(props.accessibilityLabel));
    });
    await show();
    await type(1, 'Oslo');
    await type(2, 'Olle');
    await fireEvent(field(1), 'focus');
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa fält' }));
    expect(focused.at(-1)).toMatch(/svar 3 av 4$/);
    await fireEvent(field(4), 'focus');
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa fält' }));
    expect(focused.at(-1)).toMatch(/svar 3 av 4$/);
    await type(3, 'Oboe');
    await type(4, 'Oreo');
    expect(screen.getByRole('button', { name: 'Nästa fält' })).toBeDisabled();
  });

  it('"Nästa fält" is there with the time-only rule too (BJ-451)', async () => {
    await show('time_only');
    expect(screen.getByRole('button', { name: 'Nästa fält' })).toBeOnTheScreen();
  });

  it('keeps å/ä/ö through IME composition and warns softly on a wrong first letter', async () => {
    await show();
    for (const step of ['O', 'Ö', 'Ör', 'Öre', 'Örebro']) await type(1, step);
    expect(field(1).props.value).toBe('Örebro');
    expect(screen.queryByText(/Börjar inte på/)).toBeNull();
    await type(2, 'Oslo');
    expect(screen.getByText(/Börjar inte på Ö/)).toBeOnTheScreen();
    expect(field(2).props.value).toBe('Oslo');
    await type(3, '  ');
    expect(screen.getAllByText(/Börjar inte på Ö/)).toHaveLength(1);
    expect(screen.getByText('2/4 ifyllda')).toBeOnTheScreen();
  });

  it('asks for another keyboard when the answer is in another alphabet (BJ-434)', async () => {
    await show();
    await type(1, 'Όρεμπρο');
    expect(
      screen.getByText(/Ett annat alfabet: byt tangentbord för att skriva Ö/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Börjar inte på/)).toBeNull();
  });

  it('shows the counter from 35 characters', async () => {
    await show();
    await type(1, 'Ö'.repeat(35));
    expect(screen.getByText('35/40')).toBeOnTheScreen();
  });

  it('all_filled: STOPP waits for every field, then sends press_stop', async () => {
    const after = stateSnapshot('COLLECTING', { room: { stateVersion: 13 } });
    const fake = fakeSupabase({ press_stop: () => after });
    const onStopped = jest.fn();
    await render(<Answering snapshot={answering()} clockOffsetMs={0} onStopped={onStopped} />);
    expect(stop()).toBeDisabled();
    expect(screen.getByText('Fyll i alla fält för att trycka STOPP.')).toBeOnTheScreen();
    for (const n of [1, 2, 3]) await type(n, 'Ö');
    expect(stop()).toBeDisabled();
    await type(4, 'Ölglass');
    expect(stop()).toBeEnabled();
    await fireEvent.press(stop());
    expect(fake.rpc).toHaveBeenCalledWith('press_stop', {
      p: {
        roomId: ROOM_ID,
        roundId: ROUND_ID,
        answers: ['Ö', 'Ö', 'Ö', 'Ölglass'],
        idempotencyKey: useAnswers.getState().idempotencyKey,
      },
    });
    expect(useRoom.getState().data?.snapshot.room.state).toBe('COLLECTING');
    expect(onStopped).toHaveBeenCalled();
  });

  it('half_filled: STOPP from half the fields', async () => {
    fakeSupabase({ press_stop: () => answering() });
    await show('half_filled');
    expect(screen.getByText('Fyll i minst 2 fält för att trycka STOPP.')).toBeOnTheScreen();
    await type(1, 'Ö');
    expect(stop()).toBeDisabled();
    await type(2, 'Ö');
    expect(stop()).toBeEnabled();
    await fireEvent.press(stop());
  });

  it('any_filled ("first done", BJ-416): STOPP from the first answer, with a note', async () => {
    fakeSupabase({ press_stop: () => answering() });
    await show('any_filled');
    expect(
      screen.getByText('Först klar: den som trycker STOPP först stoppar rundan för alla.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Fyll i minst ett fält för att trycka STOPP.')).toBeOnTheScreen();
    expect(stop()).toBeDisabled();
    await type(1, 'Ö');
    expect(stop()).toBeEnabled();
  });

  it('time_only: no STOPP button, a note instead', async () => {
    await show('time_only');
    expect(screen.queryByTestId('stop')).toBeNull();
    expect(screen.getByText('Omgången slutar när tiden är ute.')).toBeOnTheScreen();
  });

  it('shows a friendly toast when STOPP is refused', async () => {
    fakeSupabase({
      press_stop: () => {
        throw rpcFailure('stop_not_allowed');
      },
    });
    await show('half_filled');
    for (const n of [1, 2]) await type(n, 'Ö');
    await fireEvent.press(stop());
    expect(useToasts.getState().current?.text).toBe('Fyll i fler fält innan du trycker STOPP.');
    expect(stop()).toBeEnabled();
  });

  it('uses the generic message for unexpected failures', async () => {
    fakeSupabase({
      press_stop: () => {
        throw new Error('boom');
      },
    });
    await show('half_filled');
    for (const n of [1, 2]) await type(n, 'Ö');
    await fireEvent.press(stop());
    expect(useToasts.getState().current?.text).toBe('Något gick fel. Försök igen.');
  });

  it('turns the timer to timerLow, announces 30 s and 10 s once and pulses once', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await show();
    const fill = () => screen.getByTestId('timer-fill', { includeHiddenElements: true });
    expect(fill()).toHaveStyle({ backgroundColor: lightColors.accent });
    await act(async () => {
      jest.advanceTimersByTime(60_500);
    });
    expect(announce).toHaveBeenCalledWith('30 sekunder kvar');
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(fill()).toHaveStyle({ backgroundColor: lightColors.timerLow });
    expect(announce).toHaveBeenCalledWith('10 sekunder kvar');
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(screen.getByTestId('time-left')).toHaveTextContent('0:00');
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('locks the fields after grace and shows the offline banner', async () => {
    useConnectivity.setState({ online: false });
    await show('all_filled', { editable: false });
    expect(field(1).props.editable).toBe(false);
    expect(screen.getByText('Ingen anslutning – dina svar sparas på telefonen.')).toBeOnTheScreen();
  });

  it('copes with a snapshot without round (nothing to type)', async () => {
    await render(
      <Answering snapshot={stateSnapshot('ANSWERING', { round: null })} clockOffsetMs={0} />,
    );
    expect(screen.getByText('0/0 ifyllda')).toBeOnTheScreen();
    expect(screen.queryByTestId('time-left')).toBeNull();
  });
});

describe('useAnswers', () => {
  it('keeps the answers of the same round and ignores out-of-range or unchanged writes', () => {
    const s = useAnswers.getState();
    s.start(ROOM_ID, ROUND_ID, 2);
    s.setAnswer(0, 'Ö');
    const before = useAnswers.getState().answers;
    s.setAnswer(0, 'Ö');
    s.setAnswer(5, 'x');
    s.setAnswer(-1, 'x');
    expect(useAnswers.getState().answers).toBe(before);
    s.start(ROOM_ID, ROUND_ID, 2);
    expect(useAnswers.getState().answers).toEqual(['Ö', '']);
    s.start(ROOM_ID, 'other', 2);
    expect(useAnswers.getState().answers).toEqual(['', '']);
  });

  it('reminds that diacritics are optional in a Romanian room (BJ-359)', async () => {
    const base = answering();
    await render(
      <Answering
        snapshot={{
          ...base,
          room: { ...base.room, settings: { ...base.room.settings, language: 'ro' } },
        }}
        clockOffsetMs={0}
      />,
    );
    expect(screen.getByTestId('diacritics-hint')).toBeOnTheScreen();
    await show();
    expect(screen.queryByTestId('diacritics-hint')).toBeNull();
  });
});

const railAt = (slot: number) => ({ nativeEvent: { locationY: slot * RAIL_PITCH + 4 } });

describe('Answering in the cards layout (BJ-463)', () => {
  beforeEach(() => useSettings.setState({ answerLayout: 'cards' }));

  const input = () => screen.getByLabelText(/, svar \d av 4$/);

  it('shows one category at a time with one focused input and the side menu', async () => {
    await show();
    expect(screen.getAllByLabelText(/, svar \d av 4$/)).toHaveLength(1);
    expect(input().props.accessibilityLabel).toBe('Stad, svar 1 av 4');
    expect(input().props.autoFocus).toBe(true);
    expect(input().props.returnKeyType).toBe('next');
    expect(screen.getByTestId('deck-current')).toHaveTextContent('Stad');
    expect(screen.getByText('Börjar på Ö', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByLabelText('Glass, tom')).toBeOnTheScreen();
    expect(screen.getByTestId('deck-ghost', { includeHiddenElements: true })).toHaveTextContent(
      'Ö',
    );
  });

  it('typing ticks the category; "Nästa" goes to the next empty one, then closes the keyboard', async () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    const blur = jest.spyOn(TextInput.prototype, 'blur').mockImplementation(() => undefined);
    blur.mockClear();
    await show();
    await fireEvent(screen.getByTestId('deck-rail'), 'responderGrant', railAt(1));
    await fireEvent(screen.getByTestId('deck-rail'), 'responderRelease', railAt(1));
    expect(input().props.accessibilityLabel).toBe('Land, svar 2 av 4');
    await fireEvent.changeText(input(), 'Österrike');
    expect(screen.getByLabelText('Land, ifylld')).toBeOnTheScreen();
    await fireEvent(input(), 'submitEditing');
    expect(input().props.accessibilityLabel).toBe('Djur, svar 3 av 4');
    expect(focus).toHaveBeenCalled();
    for (const word of ['Örn', 'Ögonglass', 'Örebro']) {
      await fireEvent.changeText(input(), word);
      await fireEvent(input(), 'submitEditing');
    }
    expect(useAnswers.getState().answers).toEqual(['Örebro', 'Österrike', 'Örn', 'Ögonglass']);
    expect(blur).toHaveBeenCalledTimes(1);
    expect(screen.getByText('4/4 ifyllda')).toBeOnTheScreen();
    // All filled: the review list (BJ-475); a room has no send button, STOPP stays.
    expect(screen.getByRole('header', { name: 'Dina svar' })).toBeOnTheScreen();
    expect(screen.getByText('Ögonglass')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Klar, skicka' })).toBeNull();
    expect(screen.getByTestId('stop')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ändra Djur' }));
    expect(input().props.accessibilityLabel).toBe('Djur, svar 3 av 4');
    expect(screen.queryByRole('header', { name: 'Dina svar' })).toBeNull();
  });

  it('a wrong first letter shakes once; the next "Nästa" moves on (BJ-475)', async () => {
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    await show();
    await fireEvent.changeText(input(), 'Malmö');
    await fireEvent(input(), 'submitEditing');
    expect(input().props.accessibilityLabel).toBe('Stad, svar 1 av 4');
    await fireEvent(input(), 'submitEditing');
    expect(input().props.accessibilityLabel).toBe('Land, svar 2 av 4');
  });

  it('a swipe up anywhere moves to the next category; no "Nästa fält" button (BJ-466)', async () => {
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    await show();
    const area = screen.getByTestId('deck-swipe');
    await fireEvent(area, 'touchStart', { nativeEvent: { pageX: 0, pageY: 400 } });
    await fireEvent(area, 'touchEnd', { nativeEvent: { pageX: 0, pageY: 300 } });
    expect(input().props.accessibilityLabel).toBe('Land, svar 2 av 4');
    expect(screen.queryByRole('button', { name: 'Nästa fält' })).toBeNull();
    expect(screen.getByTestId('stop')).toBeOnTheScreen();
  });
});
