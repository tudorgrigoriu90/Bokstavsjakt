import { MAX_REPORT_SNAPSHOT_LENGTH } from '@bokstavsjakt/protocol';

import { reportSnapshot } from './snapshot';

describe('reportSnapshot (BJ-231)', () => {
  it('holds the nickname, the last 10 chat lines and the answers on screen', () => {
    const chat = Array.from({ length: 12 }, (_, i) => `rad ${i + 1}`);
    expect(reportSnapshot({ nickname: 'Saga', chat, answers: ['Stad: Örebro', 'Land: –'] })).toBe(
      [
        'nickname: Saga',
        `chat: ${chat.slice(2).join(' | ')}`,
        'answers: Stad: Örebro | Land: –',
      ].join('\n'),
    );
    expect(reportSnapshot({ nickname: 'Saga', chat: [] })).toBe('nickname: Saga');
  });

  it('never exceeds the server limit', () => {
    const long = 'x'.repeat(500);
    const out = reportSnapshot({ nickname: 'Saga', chat: Array(10).fill(long) });
    expect(out).toHaveLength(MAX_REPORT_SNAPSHOT_LENGTH);
  });
});
