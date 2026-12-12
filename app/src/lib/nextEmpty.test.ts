import { nextEmptyIndex } from './nextEmpty';

describe('nextEmptyIndex (BJ-451)', () => {
  it('finds the next empty field after the current one', () => {
    expect(nextEmptyIndex(['a', '', 'b', ''], 0)).toBe(1);
    expect(nextEmptyIndex(['a', '', 'b', ''], 1)).toBe(3);
  });

  it('wraps to the first empty field and counts blanks as empty', () => {
    expect(nextEmptyIndex(['', 'a', '  ', 'b'], 2)).toBe(0);
    expect(nextEmptyIndex(['a', 'b', ' ', 'c'], 3)).toBe(2);
  });

  it('starts from the top when no field has the focus', () => {
    expect(nextEmptyIndex(['a', '', ''], null)).toBe(1);
  });

  it('stays on the current field when it is the only empty one, null when all are filled', () => {
    expect(nextEmptyIndex(['a', '', 'b'], 1)).toBe(1);
    expect(nextEmptyIndex(['a', 'b'], 0)).toBeNull();
    expect(nextEmptyIndex([], null)).toBeNull();
  });
});
