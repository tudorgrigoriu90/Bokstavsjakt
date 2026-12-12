import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Meghívás a Kubiba',
  friend: 'Egy barátod',
  body: (n, c) => `${n} meghív a(z) ${c} szobába`,
};
