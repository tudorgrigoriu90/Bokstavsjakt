import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text, TextInput } from 'react-native';

import { lightColors } from '@/theme/tokens';

import { resetStores } from '../../../test/utils';
import { CategoryDeck, DeckSwipeArea, deckColor, swipeStep, SWIPE_MIN } from './CategoryDeck';

const LABELS = ['Djur', 'Land', 'Mat', 'Yrke'];

async function show(current: number, filled = [true, false, true, false]) {
  const onSelect = jest.fn();
  await render(
    <DeckSwipeArea enabled current={current} total={LABELS.length} onSelect={onSelect}>
      <CategoryDeck labels={LABELS} filled={filled} current={current} onSelect={onSelect}>
        <TextInput testID="input" />
      </CategoryDeck>
    </DeckSwipeArea>,
  );
  return onSelect;
}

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

describe('CategoryDeck (BJ-466)', () => {
  it('shows the current card with its neighbours peeking above and below', async () => {
    await show(1);
    expect(screen.getByTestId('deck-current')).toHaveTextContent('Land');
    expect(screen.getByTestId('deck-prev')).toHaveTextContent('Djur ✓');
    expect(screen.getByTestId('deck-next')).toHaveTextContent('Mat ✓');
    expect(screen.getByTestId('deck-position')).toHaveTextContent('2 / 4');
    expect(screen.getByText('↑ Svep ↓')).toBeOnTheScreen();
    expect(screen.getByTestId('input')).toBeOnTheScreen();
  });

  it('marks a filled current card; no neighbour past either end', async () => {
    await show(0);
    expect(screen.getByTestId('deck-current')).toHaveTextContent('Djur ✓');
    expect(screen.queryByTestId('deck-prev')).toBeNull();
    await show(3);
    expect(screen.queryByTestId('deck-next')).toBeNull();
  });

  it('a tap on a peeking neighbour selects it', async () => {
    const onSelect = await show(1);
    await fireEvent.press(screen.getByTestId('deck-next'));
    await fireEvent.press(screen.getByTestId('deck-prev'));
    expect(onSelect.mock.calls).toEqual([[2], [0]]);
  });

  it('the side menu lists every category with its state and jumps on a tap', async () => {
    const onSelect = await show(0);
    expect(screen.getByTestId('deck-item-0')).toHaveTextContent('Djur✓');
    expect(screen.getByTestId('deck-item-1')).toHaveTextContent('Land', { exact: true });
    expect(screen.getByLabelText('Yrke, tom')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('deck-item-3'));
    await fireEvent.press(screen.getByTestId('deck-item-0'));
    expect(onSelect.mock.calls).toEqual([[3]]);
  });

  it('swipes anywhere move up and down within bounds', async () => {
    const onSelect = await show(1);
    await swipe(-80);
    await swipe(80);
    await swipe(10);
    await swipe(-80, -200);
    expect(onSelect.mock.calls).toEqual([[2], [0]]);
  });

  it('a swipe past either end is ignored', async () => {
    const onSelect = await show(0);
    await swipe(80);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('a touch that starts in the side menu scrolls it instead of swiping', async () => {
    const onSelect = await show(1);
    await fireEvent(screen.getByTestId('deck-menu'), 'touchStart', {
      nativeEvent: { pageX: 0, pageY: 300 },
    });
    await fireEvent(screen.getByTestId('deck-swipe'), 'touchEnd', {
      nativeEvent: { pageX: 0, pageY: 100 },
    });
    await swipe(-80);
    expect(onSelect.mock.calls).toEqual([[2]]);
  });

  it('a touch end without a start is ignored', async () => {
    const onSelect = await show(1);
    await fireEvent(screen.getByTestId('deck-swipe'), 'touchEnd', {
      nativeEvent: { pageX: 0, pageY: 0 },
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('only fades with reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await show(2);
    expect(screen.getByTestId('deck-card')).toBeOnTheScreen();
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
