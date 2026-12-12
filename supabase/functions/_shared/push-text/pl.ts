import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Zaproszenie do Kubi',
  friend: 'Znajomy',
  body: (n, c) => `${n} zaprasza cię do pokoju ${c}`,
  requestTitle: 'Nowe zaproszenie do znajomych',
  player: 'Gracz',
  request: (n) => `${n} chce zostać twoim znajomym w Kubi`,
};
