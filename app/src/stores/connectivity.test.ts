import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

import {
  isOnline,
  reachabilityConfig,
  startConnectivityWatch,
  useConnectivity,
} from './connectivity';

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

  it('checks reachability against our own backend, not the site root or a third party', async () => {
    const config = reachabilityConfig('https://abc.supabase.co/');
    expect(config.reachabilityUrl).toBe('https://abc.supabase.co/auth/v1/health');
    expect(config.reachabilityMethod).toBe('HEAD');
    // Any answer from the backend (even 401 without a key) means the internet is reachable.
    expect(await config.reachabilityTest({ status: 401 } as Response)).toBe(true);
    expect(await config.reachabilityTest({ status: 200 } as Response)).toBe(true);
    expect(await config.reachabilityTest({ status: 503 } as Response)).toBe(false);
  });

  it('configures NetInfo with the backend check when a Supabase URL is given', () => {
    jest.mocked(NetInfo.configure).mockClear();
    startConnectivityWatch('https://abc.supabase.co')();
    expect(NetInfo.configure).toHaveBeenCalledWith(
      expect.objectContaining({ reachabilityUrl: 'https://abc.supabase.co/auth/v1/health' }),
    );
    jest.mocked(NetInfo.configure).mockClear();
    startConnectivityWatch()();
    expect(NetInfo.configure).not.toHaveBeenCalled();
  });
});
