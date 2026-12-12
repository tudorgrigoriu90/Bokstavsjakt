import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Pozvánka do Kubi',
  friend: 'Kamarád',
  body: (n, c) => `${n} tě zve do místnosti ${c}`,
};
