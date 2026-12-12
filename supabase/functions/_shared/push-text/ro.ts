import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Invitație în Kubi',
  friend: 'Cineva',
  body: (n, c) => `${n} te invită în camera ${c}`,
  requestTitle: 'Cerere de prietenie nouă',
  player: 'Cineva',
  request: (n) => `${n} ți-a trimis o cerere de prietenie în Kubi`,
};
