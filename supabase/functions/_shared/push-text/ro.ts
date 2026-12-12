import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Invitație în Kubi',
  friend: 'Un prieten',
  body: (n, c) => `${n} te invită în camera ${c}`,
};
