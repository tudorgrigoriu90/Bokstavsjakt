import type { RpcRequest, RpcResponse } from '@bokstavsjakt/protocol';

import { callRpc } from './rpc';

export type CategorySet = RpcResponse<'save_category_set'>;
export type Category = CategorySet['categories'][number];
export type SaveCategorySet = RpcRequest<'save_category_set'>;

/** The caller's saved sets (Pro, FR-062). Owner-only by RLS. */
export async function listCategorySets(): Promise<CategorySet[]> {
  return (await callRpc('list_category_sets', {})).sets;
}

/** Creates (no id) or updates a set. Errors: `pro_required`, `set_limit`, `profanity`. */
export function saveCategorySet(req: SaveCategorySet): Promise<CategorySet> {
  return callRpc('save_category_set', req);
}

export async function deleteCategorySet(id: string): Promise<void> {
  await callRpc('delete_category_set', { id });
}
