import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Kubi invite',
  friend: 'A friend',
  body: (n, c) => `${n} invites you to room ${c}`,
};
