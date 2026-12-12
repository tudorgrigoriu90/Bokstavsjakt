import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Zaproszenie do Kubi',
  friend: 'Znajomy',
  body: (n, c) => `${n} zaprasza cię do pokoju ${c}`,
};
