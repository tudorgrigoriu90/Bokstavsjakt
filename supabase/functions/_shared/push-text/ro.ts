import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Invitație în Kubi',
  friend: 'Un prieten',
  body: (n, c) => `${n} te invită în camera ${c}`,
  requestTitle: 'Cerere de prietenie nouă',
  player: 'Un jucător',
  request: (n) => `${n} vrea să fie prietenul tău în Kubi`,
};
