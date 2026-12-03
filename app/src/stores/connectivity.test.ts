import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

import { isOnline, startConnectivityWatch, useConnectivity } from './connectivity';

afterEach(() => useConnectivity.setState({ online: true }));

const state = (p: Partial<NetInfoState>) => p as NetInfoState;

describe('connectivity (BJ-140)', () => {
  it.each([
    [{ isConnected: true, isInternetReachable: true }, true],
    [{ isConnected: true, isInternetReachable: null }, true],
    [{ isConnected: null, isInternetReachable: null }, true],
    [{ isConnected: false, isInternetReachable: null }, false],
    [{ isConnected: true, isInternetReachable: false }, false],
  ])('isOnline(%o) = %s', (s, expected) => {
    expect(isOnline(state(s))).toBe(expected);
  });

  it('follows NetInfo until stopped', () => {
    let listener: (s: NetInfoState) => void = () => undefined;
    const unsubscribe = jest.fn();
    jest.mocked(NetInfo.addEventListener).mockImplementationOnce((fn) => {
      listener = fn;
      return unsubscribe;
    });
    const stop = startConnectivityWatch();
    listener(state({ isConnected: false, isInternetReachable: false }));
    expect(useConnectivity.getState().online).toBe(false);
    listener(state({ isConnected: true, isInternetReachable: true }));
    expect(useConnectivity.getState().online).toBe(true);
    stop();
    expect(unsubscribe).toHaveBeenCalled();
  });
});
