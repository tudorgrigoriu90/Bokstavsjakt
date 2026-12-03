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

/** Root-layout effect: mirrors NetInfo into the store; returns the unsubscribe function. */
export function startConnectivityWatch(): () => void {
  return NetInfo.addEventListener((state) => {
    useConnectivity.setState({ online: isOnline(state) });
  });
}
