import type { RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

export type AppConfig = RpcResponse<'get_app_config'>;

/** Version gate and feature flags for this app version (NFR-REL-6). */
export function getAppConfig(appVersion: string): Promise<AppConfig> {
  return callRpc('get_app_config', { appVersion });
}
