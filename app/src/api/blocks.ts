import type { RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

// docs/API.md §3 `list_blocks` / `set_block` (FR-091).
export type BlockEntry = RpcResponse<'list_blocks'>['blocks'][number];
export type BlockKind = BlockEntry['kind'];

export async function listBlocks(): Promise<BlockEntry[]> {
  const res = await callRpc('list_blocks', {});
  return res.blocks;
}

/** `kind: null` removes the mute/block. */
export async function setBlock(userId: string, kind: BlockKind | null): Promise<void> {
  await callRpc('set_block', { userId, kind });
}
