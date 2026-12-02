import { deepFreeze, type Label } from './types';

/**
 * Snabbfraser (FR-081, BJ-220): the only chat in the default `phrases` mode. Clients send a
 * `phraseId` (docs/API.md `send_chat`), so ids are stable; never reuse or rename one.
 */
export interface QuickPhrase {
  readonly id: string;
  readonly text: Label;
}

const ROWS: readonly (readonly [string, string, string])[] = [
  ['hej', 'Hej allihop! 👋', 'Hi everyone! 👋'],
  ['lycka-till', 'Lycka till!', 'Good luck!'],
  ['snyggt', 'Snyggt!', 'Nice one!'],
  ['bra-ord', 'Bra ord!', 'Great word!'],
  ['raknas-inte', 'Det där räknas inte 😅', "That doesn't count 😅"],
  ['hur-tankte-du', 'Hur tänkte du där? 😄', 'What were you thinking? 😄'],
  ['sa-nara', 'Så nära!', 'So close!'],
  ['svar-bokstav', 'Vilken svår bokstav!', 'What a tricky letter!'],
  ['kom-inte-pa', 'Jag kom inte på något…', 'My mind went blank…'],
  ['skynda', 'Skynda på! ⏱️', 'Hurry up! ⏱️'],
  ['vanta', 'Vänta lite!', 'Hold on a sec!'],
  ['klar', 'Jag är klar!', "I'm done!"],
  ['haha', 'Haha! 😂', 'Haha! 😂'],
  ['imponerande', 'Imponerande! 💪', 'Impressive! 💪'],
  ['tjuvkik', 'Tjuvkikade du? 👀', 'Were you peeking? 👀'],
  ['forlat', 'Förlåt, mitt fel!', 'Sorry, my bad!'],
  ['grattis', 'Grattis! 🎉', 'Congrats! 🎉'],
  ['bra-spelat', 'Bra spelat!', 'Well played!'],
  ['revansch', 'Jag vill ha revansch!', 'I want a rematch!'],
  ['en-runda-till', 'En runda till?', 'One more round?'],
  ['kort-paus', 'Kort paus?', 'Quick break?'],
  ['tack', 'Tack för spelet!', 'Thanks for the game!'],
  ['hej-da', 'Hej då! 👋', 'Bye! 👋'],
  ['kul', 'Vad kul det här var!', 'That was fun!'],
];

export const QUICK_PHRASES: readonly QuickPhrase[] = deepFreeze(
  ROWS.map(([id, sv, en]) => ({ id, text: { sv, en } })),
);

export function getQuickPhrase(id: string): QuickPhrase | undefined {
  return QUICK_PHRASES.find((p) => p.id === id);
}

/** Fixed reaction set for `send_reaction` on the results screen (FR-081). */
export const REACTION_EMOJI = Object.freeze([
  '👏',
  '😂',
  '😮',
  '🔥',
  '❤️',
  '🙈',
  '🤔',
  '🎉',
] as const);
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export function isReactionEmoji(value: string): value is ReactionEmoji {
  return (REACTION_EMOJI as readonly string[]).includes(value);
}
