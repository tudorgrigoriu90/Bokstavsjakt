import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { create } from 'zustand';

/**
 * Device connectivity for offline banners (BJ-140). Optimistic: "unknown" counts as online, so
 * the banner only shows when the OS reports no connection or no internet.
 */
export interface ConnectivityState {
  online: boolean;
}

export const useConnectivity = create<ConnectivityState>()(() => ({ online: true }));

export function isOnline(
  state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>,
): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/**
 * NetInfo's internet check probes a URL. Its defaults are wrong for us: on web it fetches the site
 * root (a 404 on the project Pages site, so the browser game always looked offline), and on native
 * it pings a third-party host. We probe our own backend instead; any answer below 500 (even 401
 * without a key) proves the internet, and the backend, are reachable.
 */
export function reachabilityConfig(supabaseUrl: string) {
  return {
    reachabilityUrl: `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/health`,
    reachabilityMethod: 'HEAD' as const,
    reachabilityTest: (response: Response) => Promise.resolve(response.status < 500),
  };
}

/**
 * Root-layout effect: mirrors NetInfo into the store; returns the unsubscribe function. With the
 * Supabase URL, reachability is checked against that backend (`reachabilityConfig`).
 */
export function startConnectivityWatch(supabaseUrl?: string): () => void {
  if (supabaseUrl) NetInfo.configure(reachabilityConfig(supabaseUrl));
  return NetInfo.addEventListener((state) => {
    useConnectivity.setState({ online: isOnline(state) });
  });
}
