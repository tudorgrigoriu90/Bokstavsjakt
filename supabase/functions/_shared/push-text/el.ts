import type { PushText } from './types.ts';

export const text: PushText = {
  title: 'Πρόσκληση στο Kubi',
  friend: 'Κάποιος',
  body: (n, c) => `${n} σε προσκαλεί στο δωμάτιο ${c}`,
  requestTitle: 'Νέο αίτημα φιλίας',
  player: 'Κάποιος',
  request: (n) => `${n} σου έστειλε αίτημα φιλίας στο Kubi`,
};
