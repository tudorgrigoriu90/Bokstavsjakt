import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Zaproszenie do Kubi',
  friend: 'Ktoś',
  body: (n, c) => `${n} zaprasza cię do pokoju ${c}`,
  requestTitle: 'Nowe zaproszenie do znajomych',
  player: 'Ktoś',
  request: (n) => `${n} wysyła ci zaproszenie do znajomych w Kubi`,
};
