import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Meghívás a Kubiba',
  friend: 'Valaki',
  body: (n, c) => `${n} meghív egy szobába: ${c}`,
  requestTitle: 'Új barátkérés',
  player: 'Valaki',
  request: (n) => `${n} barátkérést küldött a Kubiban`,
};
