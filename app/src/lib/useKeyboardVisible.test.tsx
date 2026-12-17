import { act, renderHook } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { useKeyboardVisible } from './useKeyboardVisible';

type Handler = () => void;

function captureKeyboard() {
  const handlers: Record<string, Handler> = {};
  const remove = jest.fn();
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, h: Handler) => {
    handlers[event] = h;
    return { remove };
  }) as unknown as typeof Keyboard.addListener);
  return { handlers, remove };
}

afterEach(() => jest.restoreAllMocks());

describe('useKeyboardVisible (BJ-487)', () => {
  it('follows the keyboard opening and closing and unsubscribes', async () => {
    const { handlers, remove } = captureKeyboard();
    const hook = await renderHook(() => useKeyboardVisible());
    expect(hook.result.current).toBe(false);
    await act(() => handlers.keyboardDidShow?.());
    expect(hook.result.current).toBe(true);
    await act(() => handlers.keyboardDidHide?.());
    expect(hook.result.current).toBe(false);
    await hook.unmount();
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
