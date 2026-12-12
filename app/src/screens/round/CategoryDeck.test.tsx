import { fireEvent, render, screen } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { resetStores } from '../../../test/utils';
import { CategoryDeck, swipeStep, SWIPE_MIN } from './CategoryDeck';

const LABELS = ['Djur', 'Land', 'Mat', 'Yrke'];

async function show(current: number, filled = [true, false, true, false]) {
  const onSelect = jest.fn();
  await render(
    <CategoryDeck labels={LABELS} filled={filled} current={current} onSelect={onSelect}>
      <TextInput testID="input" />
    </CategoryDeck>,
  );
  return onSelect;
}

async function swipe(dx: number, dy: number) {
  const card = screen.getByTestId('deck-card');
  await fireEvent(card, 'touchStart', { nativeEvent: { pageX: 100, pageY: 300 } });
  await fireEvent(card, 'touchEnd', { nativeEvent: { pageX: 100 + dx, pageY: 300 + dy } });
}

afterEach(resetStores);

describe('swipeStep (BJ-463)', () => {
  it('swiping up goes to the next category, down to the previous one', async () => {
    expect(swipeStep(0, -SWIPE_MIN)).toBe(1);
    expect(swipeStep(10, SWIPE_MIN + 20)).toBe(-1);
  });

  it('ignores short and mostly sideways moves', async () => {
    expect(swipeStep(0, SWIPE_MIN - 1)).toBe(0);
    expect(swipeStep(-120, -80)).toBe(0);
  });
});

describe('CategoryDeck (BJ-463)', () => {
  it('shows the current category on top with its neighbours and their ticks', async () => {
    await show(1);
    expect(screen.getByTestId('deck-current')).toHaveTextContent('Land');
    expect(screen.getByTestId('deck-prev')).toHaveTextContent('Djur ✓');
    expect(screen.getByTestId('deck-next')).toHaveTextContent('Mat ✓');
    expect(screen.getByTestId('deck-position')).toHaveTextContent('2/4');
    expect(screen.getByTestId('input')).toBeTruthy();
  });

  it('marks the current category when it is filled; no neighbour before the first', async () => {
    await show(0);
    expect(screen.getByTestId('deck-current')).toHaveTextContent('Djur ✓');
    expect(screen.queryByTestId('deck-prev')).toBeNull();
  });

  it('has no neighbour after the last category', async () => {
    await show(3);
    expect(screen.queryByTestId('deck-next')).toBeNull();
  });

  it('a neighbour press selects it', async () => {
    const onSelect = await show(1);
    await fireEvent.press(screen.getByTestId('deck-next'));
    await fireEvent.press(screen.getByTestId('deck-prev'));
    expect(onSelect.mock.calls).toEqual([[2], [0]]);
  });

  it('the side menu lists every category with its state and jumps on press', async () => {
    const onSelect = await show(0);
    expect(screen.getByTestId('deck-item-0')).toHaveTextContent('✓ Djur');
    expect(screen.getByTestId('deck-item-1')).toHaveTextContent('○ Land');
    expect(screen.getByLabelText('Yrke, tom')).toBeTruthy();
    expect(screen.getAllByLabelText('Mat, ifylld').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByTestId('deck-item-3'));
    expect(onSelect).toHaveBeenCalledWith(3);
  });

  it('pressing the current category in the menu does nothing', async () => {
    const onSelect = await show(2);
    await fireEvent.press(screen.getByTestId('deck-item-2'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('swipes up and down move between categories within bounds', async () => {
    const onSelect = await show(1);
    await swipe(0, -80);
    await swipe(0, 80);
    await swipe(0, 10);
    expect(onSelect.mock.calls).toEqual([[2], [0]]);
  });

  it('a swipe past either end is ignored', async () => {
    const first = await show(0);
    await swipe(0, 80);
    expect(first).not.toHaveBeenCalled();
  });

  it('a touch end without a start is ignored', async () => {
    const onSelect = await show(1);
    await fireEvent(screen.getByTestId('deck-card'), 'touchEnd', {
      nativeEvent: { pageX: 0, pageY: 0 },
    });
    expect(onSelect).not.toHaveBeenCalled();
  });
});
