import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Keyboard, Text, TextInput } from 'react-native';

import { lightColors } from '@/theme/tokens';

import { resetStores } from '../../../test/utils';
import {
  CategoryDeck,
  DeckSwipeArea,
  deckColor,
  RAIL_HOLD_MS,
  RAIL_PITCH,
  swipeStep,
  SWIPE_MIN,
  type CategoryDeckProps,
} from './CategoryDeck';

const LABELS = ['Djur', 'Land', 'Mat', 'Yrke'];

const ANSWERS = ['Råtta', '', 'Rån', ''];

async function show(current: number, more: Partial<CategoryDeckProps> = {}) {
  const onSelect = jest.fn();
  const onReview = jest.fn();
  await render(
    <DeckSwipeArea enabled current={current} total={LABELS.length} onSelect={onSelect}>
      <CategoryDeck
        labels={LABELS}
        filled={[true, false, true, false]}
        answers={ANSWERS}
        current={current}
        onSelect={onSelect}
        letter="R"
        review={false}
        onReview={onReview}
        {...more}
      >
        <TextInput testID="input" />
      </CategoryDeck>
    </DeckSwipeArea>,
  );
  return { onSelect, onReview };
}

const rail = () => screen.getByTestId('deck-rail');
const at = (slot: number) => ({ nativeEvent: { locationY: slot * RAIL_PITCH + 4 } });

async function swipe(dy: number, dx = 0) {
  const area = screen.getByTestId('deck-swipe');
  await fireEvent(area, 'touchStart', { nativeEvent: { pageX: 100, pageY: 300 } });
  await fireEvent(area, 'touchEnd', { nativeEvent: { pageX: 100 + dx, pageY: 300 + dy } });
}

afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

describe('swipeStep (BJ-463)', () => {
  it('up goes to the next category, down to the previous one', () => {
    expect(swipeStep(0, -SWIPE_MIN)).toBe(1);
    expect(swipeStep(10, SWIPE_MIN + 20)).toBe(-1);
  });

  it('ignores short and mostly sideways moves', () => {
    expect(swipeStep(0, SWIPE_MIN - 1)).toBe(0);
    expect(swipeStep(-120, -80)).toBe(0);
  });
});

describe('deckColor (BJ-466)', () => {
  it('gives each position its pastel and repeats after eight', () => {
    expect(deckColor(lightColors, 0)).toBe(lightColors.deck1);
    expect(deckColor(lightColors, 2)).toBe(lightColors.deck3);
    expect(deckColor(lightColors, 9)).toBe(lightColors.deck2);
  });
});

describe('CategoryDeck (BJ-466, BJ-475)', () => {
  it('shows one category with its position, the letter behind it and the input', async () => {
    await show(1);
    expect(screen.getByTestId('deck-current')).toHaveTextContent('Land');
    expect(screen.getByTestId('deck-position')).toHaveTextContent('2 av 4');
    expect(screen.getByTestId('deck-ghost', { includeHiddenElements: true })).toHaveTextContent(
      'R',
    );
    expect(screen.getByTestId('input')).toBeOnTheScreen();
  });

  it('the dot rail marks this category and the answered ones', async () => {
    await show(1);
    expect(screen.getByTestId('deck-dot-0')).toHaveTextContent('✓');
    expect(screen.getByTestId('deck-dot-1')).not.toHaveTextContent('✓');
    expect(screen.getByLabelText('Land, tom')).toHaveProp('accessibilityState', { selected: true });
    expect(screen.getByLabelText('Mat, ifylld')).toBeOnTheScreen();
  });

  it('a tap on a dot jumps there; a tap on this one does nothing', async () => {
    const { onSelect } = await show(1);
    await fireEvent(rail(), 'responderGrant', at(3));
    await fireEvent(rail(), 'responderRelease', at(3));
    await fireEvent(rail(), 'responderGrant', at(1));
    await fireEvent(rail(), 'responderRelease', at(1));
    expect(onSelect.mock.calls).toEqual([[3]]);
  });

  it('sliding along the rail shows the category under the finger; letting go jumps', async () => {
    const { onSelect } = await show(0);
    await fireEvent(rail(), 'responderGrant', at(0));
    await fireEvent(rail(), 'responderMove', at(0));
    expect(screen.queryByTestId('deck-tip')).toBeNull();
    await fireEvent(rail(), 'responderMove', at(2));
    expect(screen.getByTestId('deck-tip')).toHaveTextContent('Mat · klar ✓');
    await fireEvent(rail(), 'responderMove', { nativeEvent: { locationY: 999 } });
    expect(screen.getByTestId('deck-tip')).toHaveTextContent('Yrke · tom');
    await fireEvent(rail(), 'responderRelease', at(3));
    expect(screen.queryByTestId('deck-tip')).toBeNull();
    expect(onSelect.mock.calls).toEqual([[3]]);
  });

  it('holding a dot peeks without moving; a cancelled touch jumps nowhere', async () => {
    jest.useFakeTimers();
    const { onSelect } = await show(0);
    await fireEvent(rail(), 'responderGrant', at(1));
    await act(() => jest.advanceTimersByTime(RAIL_HOLD_MS));
    expect(screen.getByTestId('deck-tip')).toHaveTextContent('Land · tom');
    await fireEvent(rail(), 'responderTerminate', at(1));
    expect(screen.queryByTestId('deck-tip')).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
    await fireEvent(rail(), 'responderGrant', { nativeEvent: { locationY: -20 } });
    await fireEvent(rail(), 'responderRelease', at(0));
    expect(onSelect).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('screen readers activate a dot', async () => {
    const { onSelect } = await show(0);
    const act2 = (i: number, actionName: string) =>
      fireEvent(screen.getByTestId(`deck-dot-${i}`), 'accessibilityAction', {
        nativeEvent: { actionName },
      });
    await act2(2, 'activate');
    await act2(0, 'activate');
    await act2(3, 'magicTap');
    expect(onSelect.mock.calls).toEqual([[2]]);
  });

  it('"⌄" goes to the next category and stops at the last', async () => {
    const { onSelect } = await show(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa kategori' }));
    expect(onSelect.mock.calls).toEqual([[3]]);
    await show(3);
    expect(screen.getByRole('button', { name: 'Nästa kategori' })).toBeDisabled();
  });

  it('"Dina svar" asks for the review list', async () => {
    const { onReview } = await show(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Dina svar' }));
    expect(onReview).toHaveBeenCalledWith(true);
  });

  it('the review list shows every answer; ✎ goes back to it; a room has no send button', async () => {
    const { onSelect, onReview } = await show(0, { review: true });
    expect(screen.getByRole('header', { name: 'Dina svar' })).toBeOnTheScreen();
    expect(screen.getByText('Råtta')).toBeOnTheScreen();
    expect(screen.getAllByText('tomt')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Ändra Yrke' }));
    expect(onReview).toHaveBeenCalledWith(false);
    expect(onSelect).toHaveBeenCalledWith(3);
    await fireEvent.press(screen.getByRole('link', { name: 'Tillbaka till kategorierna' }));
    expect(onReview).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Klar, skicka' })).toBeNull();
  });

  it('solo and daily send from the review list', async () => {
    const onFinish = jest.fn();
    await show(0, { review: true, onFinish });
    await fireEvent.press(screen.getByRole('button', { name: 'Klar, skicka' }));
    expect(onFinish).toHaveBeenCalled();
  });

  it('packs tighter while the keyboard is open: the card scrolls, the buttons step aside (BJ-487)', async () => {
    const handlers: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, h: () => void) => {
      handlers[event] = h;
      return { remove: jest.fn() };
    }) as unknown as typeof Keyboard.addListener);
    await show(1);
    expect(screen.getByTestId('deck-scroll')).toBeOnTheScreen();
    expect(screen.getByTestId('deck-review')).toBeOnTheScreen();
    await act(() => handlers.keyboardDidShow?.());
    expect(screen.queryByTestId('deck-review')).toBeNull();
    expect(screen.queryByTestId('deck-down')).toBeNull();
    expect(screen.getByTestId('deck-current')).toHaveTextContent('Land');
    expect(screen.getByTestId('input')).toBeOnTheScreen();
    await act(() => handlers.keyboardDidHide?.());
    expect(screen.getByTestId('deck-review')).toBeOnTheScreen();
  });

  it('a shake and a new category animate; only fades with reduced motion', async () => {
    await show(1, { shake: 1 });
    expect(screen.getByTestId('deck-card')).toBeOnTheScreen();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await show(2, { shake: 2 });
    expect(screen.getByTestId('deck-card')).toBeOnTheScreen();
  });

  it('swipes anywhere move up and down within bounds', async () => {
    const { onSelect } = await show(1);
    await swipe(-80);
    await swipe(80);
    await swipe(10);
    await swipe(-80, -200);
    expect(onSelect.mock.calls).toEqual([[2], [0]]);
  });

  it('a swipe past either end is ignored', async () => {
    const { onSelect } = await show(0);
    await swipe(80);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('a touch that starts on the dot rail is not a swipe', async () => {
    const { onSelect } = await show(1);
    await fireEvent(rail(), 'touchStart', { nativeEvent: { pageX: 0, pageY: 300 } });
    await fireEvent(screen.getByTestId('deck-swipe'), 'touchEnd', {
      nativeEvent: { pageX: 0, pageY: 100 },
    });
    await swipe(-80);
    expect(onSelect.mock.calls).toEqual([[2]]);
  });

  it('a touch end without a start is ignored', async () => {
    const { onSelect } = await show(1);
    await fireEvent(screen.getByTestId('deck-swipe'), 'touchEnd', {
      nativeEvent: { pageX: 0, pageY: 0 },
    });
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('DeckSwipeArea (BJ-466)', () => {
  it('renders the children as they are when off', async () => {
    await render(
      <DeckSwipeArea enabled={false} current={0} total={2} onSelect={jest.fn()}>
        <Text>list</Text>
      </DeckSwipeArea>,
    );
    expect(screen.getByText('list')).toBeOnTheScreen();
    expect(screen.queryByTestId('deck-swipe')).toBeNull();
  });
});
