/**
 * The closed analytics event list (NFR-OBS-1, ADR-0008). Every property is a number, a boolean or
 * one value of a fixed enum, so free text (answers, nicknames, chat) cannot be sent: such a
 * payload fails `validateEvent`. Adding an event = a row here + docs/PRIVACY.md.
 */
type PropSpec = 'number' | 'boolean' | readonly string[];

export const EVENT_SPECS = {
  app_open: {},
  room_created: {
    maxPlayers: 'number',
    rounds: 'number',
    categories: 'number',
    hostIsPro: 'boolean',
  },
  room_joined: { source: ['code', 'link', 'qr', 'quick_play', 'public_list'] },
  game_started: { players: 'number', rounds: 'number' },
  round_completed: { roundNumber: 'number', players: 'number' },
  game_completed: { rounds: 'number', players: 'number' },
  daily_started: {},
  daily_completed: { points: 'number' },
  store_viewed: { source: ['home', 'settings', 'limit', 'profile', 'promo'] },
  purchase_completed: { product: ['pro', 'pack'] },
  limit_hit: { limit: ['players', 'custom_categories', 'saved_sets', 'pack', 'pass_players'] },
  report_sent: { reason: ['nickname', 'chat', 'answers', 'behaviour', 'other'] },
} as const satisfies Record<string, Record<string, PropSpec>>;

export type EventName = keyof typeof EVENT_SPECS;

type PropType<S> = S extends 'number'
  ? number
  : S extends 'boolean'
    ? boolean
    : S extends readonly (infer V)[]
      ? V
      : never;

export type EventProps<N extends EventName> = {
  [K in keyof (typeof EVENT_SPECS)[N]]: PropType<(typeof EVENT_SPECS)[N][K]>;
};

export const EVENT_NAMES = Object.keys(EVENT_SPECS) as EventName[];

/** Returns null when the event is allowed, otherwise the reason it is rejected. */
export function validateEvent(name: string, props: Record<string, unknown>): string | null {
  if (!(name in EVENT_SPECS)) return `unknown event ${name}`;
  const spec: Record<string, PropSpec> = EVENT_SPECS[name as EventName];
  for (const key of Object.keys(props)) {
    if (!(key in spec)) return `unknown property ${key}`;
  }
  for (const [key, type] of Object.entries(spec)) {
    const value = props[key];
    if (type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) return `${key} must be a number`;
    } else if (type === 'boolean') {
      if (typeof value !== 'boolean') return `${key} must be a boolean`;
    } else if (typeof value !== 'string' || !type.includes(value)) {
      return `${key} must be one of ${type.join('/')}`;
    }
  }
  return null;
}
