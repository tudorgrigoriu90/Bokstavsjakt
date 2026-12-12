import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Meghívás a Kubiba',
  friend: 'Egy barátod',
  body: (n, c) => `${n} meghív a(z) ${c} szobába`,
  requestTitle: 'Új barátkérés',
  player: 'Egy játékos',
  request: (n) => `${n} a barátod szeretne lenni a Kubiban`,
};
