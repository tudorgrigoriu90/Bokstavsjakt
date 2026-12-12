import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Πρόσκληση στο Kubi',
  friend: 'Ένας φίλος',
  body: (n, c) => `${n} σε προσκαλεί στο δωμάτιο ${c}`,
  requestTitle: 'Νέο αίτημα φιλίας',
  player: 'Ένας παίκτης',
  request: (n) => `${n} θέλει να γίνει φίλος σου στο Kubi`,
};
