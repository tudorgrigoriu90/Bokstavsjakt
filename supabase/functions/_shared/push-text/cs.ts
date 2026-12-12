import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Pozvánka do Kubi',
  friend: 'Někdo',
  body: (n, c) => `${n} tě zve do místnosti ${c}`,
  requestTitle: 'Nová žádost o přátelství',
  player: 'Někdo',
  request: (n) => `${n} ti posílá žádost o přátelství v Kubi`,
};
