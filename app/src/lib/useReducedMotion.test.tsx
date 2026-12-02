import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useReducedMotion } from './useReducedMotion';

type Listener = (v: boolean) => void;

afterEach(() => jest.restoreAllMocks());

function mockA11y(initial: Promise<boolean>) {
  let listener: Listener = () => undefined;
  const remove = jest.fn();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(initial);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_e, l) => {
    listener = l as Listener;
    return { remove } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>;
  });
  return { emit: (v: boolean) => listener(v), remove };
}

describe('useReducedMotion', () => {
  it('reads the OS setting and follows changes', async () => {
    const a11y = mockA11y(Promise.resolve(true));
    const { result, unmount } = await renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
    await act(() => a11y.emit(false));
    expect(result.current).toBe(false);
    await unmount();
    expect(a11y.remove).toHaveBeenCalled();
  });

  it('stays false when the query fails or resolves after unmount', async () => {
    mockA11y(Promise.reject(new Error('nope')));
    const { result } = await renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);

    let resolve: (v: boolean) => void = () => undefined;
    mockA11y(new Promise<boolean>((r) => (resolve = r)));
    const late = await renderHook(() => useReducedMotion());
    await late.unmount();
    resolve(true);
    expect(late.result.current).toBe(false);
  });
});
