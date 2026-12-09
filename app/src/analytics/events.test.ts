import { EVENT_NAMES, validateEvent } from './events';

describe('analytics event list (NFR-OBS-1)', () => {
  it('is the closed list from ADR-0008', () => {
    expect(EVENT_NAMES).toEqual([
      'app_open',
      'room_created',
      'room_joined',
      'game_started',
      'round_completed',
      'game_completed',
      'daily_started',
      'daily_completed',
      'store_viewed',
      'purchase_completed',
      'limit_hit',
      'report_sent',
    ]);
  });

  it('accepts documented events with typed properties', () => {
    expect(validateEvent('app_open', {})).toBeNull();
    expect(
      validateEvent('room_created', { maxPlayers: 8, rounds: 5, categories: 8, hostIsPro: false }),
    ).toBeNull();
    expect(validateEvent('room_joined', { source: 'qr' })).toBeNull();
    expect(validateEvent('room_joined', { source: 'quick_play' })).toBeNull();
  });

  it.each([
    ['unknown event', 'answer_typed', {}, 'unknown event answer_typed'],
    ['extra property', 'app_open', { nickname: 'Åsa' }, 'unknown property nickname'],
    [
      'free text for an enum',
      'room_joined',
      { source: 'Kalle' },
      'source must be one of code/link/qr/quick_play/public_list',
    ],
    ['missing number', 'daily_completed', {}, 'points must be a number'],
    ['NaN', 'daily_completed', { points: Number.NaN }, 'points must be a number'],
    [
      'string for a boolean',
      'room_created',
      { maxPlayers: 8, rounds: 5, categories: 8, hostIsPro: 'yes' },
      'hostIsPro must be a boolean',
    ],
  ])('rejects %s', (_label, name, props, reason) => {
    expect(validateEvent(name, props)).toBe(reason);
  });
});
