import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Inbjudan i Kubi',
  friend: 'En vän',
  body: (n, c) => `${n} bjuder in dig till rum ${c}`,
  requestTitle: 'Ny vänförfrågan',
  player: 'En spelare',
  request: (n) => `${n} vill bli din vän i Kubi`,
};
