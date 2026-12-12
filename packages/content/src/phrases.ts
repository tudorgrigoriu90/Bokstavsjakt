import { PHRASE_TEXT_DATA } from './phrase-texts.gen';
import { deepFreeze, type Label } from './types';

/**
 * Snabbfraser (FR-081, BJ-220): the only chat in the default `phrases` mode. Clients send a
 * `phraseId` (docs/API.md `send_chat`), so ids are stable; never reuse or rename one.
 */
export interface QuickPhrase {
  readonly id: string;
  /**
   * Swedish, English and Romanian (BJ-351): phrases are app copy, not room-language content.
   * Another app language adds `phrases/<lang>.json` (phrase id → text); read with `phraseText`.
   */
  readonly text: Label & { readonly ro: string };
}

const ROWS: readonly (readonly [string, string, string, string])[] = [
  ['hej', 'Hej allihop! 👋', 'Hi everyone! 👋', 'Salut tuturor! 👋'],
  ['lycka-till', 'Lycka till!', 'Good luck!', 'Baftă!'],
  ['snyggt', 'Snyggt!', 'Nice one!', 'Frumos!'],
  ['bra-ord', 'Bra ord!', 'Great word!', 'Ce cuvânt bun!'],
  ['raknas-inte', 'Det där räknas inte 😅', "That doesn't count 😅", 'Asta nu se pune 😅'],
  [
    'hur-tankte-du',
    'Hur tänkte du där? 😄',
    'What were you thinking? 😄',
    'La ce te-ai gândit? 😄',
  ],
  ['sa-nara', 'Så nära!', 'So close!', 'Ce aproape!'],
  ['svar-bokstav', 'Vilken svår bokstav!', 'What a tricky letter!', 'Ce literă grea!'],
  ['kom-inte-pa', 'Jag kom inte på något…', 'My mind went blank…', 'Nu mi-a venit nimic…'],
  ['skynda', 'Skynda på! ⏱️', 'Hurry up! ⏱️', 'Grăbește-te! ⏱️'],
  ['vanta', 'Vänta lite!', 'Hold on a sec!', 'Stai puțin!'],
  ['klar', 'Jag är klar!', "I'm done!", 'Am terminat!'],
  ['haha', 'Haha! 😂', 'Haha! 😂', 'Haha! 😂'],
  ['imponerande', 'Imponerande! 💪', 'Impressive! 💪', 'Impresionant! 💪'],
  ['tjuvkik', 'Tjuvkikade du? 👀', 'Were you peeking? 👀', 'Ai tras cu ochiul? 👀'],
  ['forlat', 'Förlåt, mitt fel!', 'Sorry, my bad!', 'Scuze, greșeala mea!'],
  ['grattis', 'Grattis! 🎉', 'Congrats! 🎉', 'Felicitări! 🎉'],
  ['bra-spelat', 'Bra spelat!', 'Well played!', 'Bine jucat!'],
  ['revansch', 'Jag vill ha revansch!', 'I want a rematch!', 'Vreau revanșa!'],
  ['en-runda-till', 'En runda till?', 'One more round?', 'Încă o rundă?'],
  ['kort-paus', 'Kort paus?', 'Quick break?', 'O pauză scurtă?'],
  ['tack', 'Tack för spelet!', 'Thanks for the game!', 'Mersi pentru joc!'],
  ['hej-da', 'Hej då! 👋', 'Bye! 👋', 'Pa! 👋'],
  ['kul', 'Vad kul det här var!', 'That was fun!', 'Ce distractiv a fost!'],
];

/**
 * The texts of one phrase in the app languages added as data (BJ-425): `data` is language →
 * phrase id → text, from `phrases/<lang>.json`. A language must have every phrase.
 */
export function extraPhraseTexts(
  id: string,
  data: Readonly<Record<string, unknown>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [lang, texts] of Object.entries(data)) {
    const text = (texts as Record<string, unknown> | null)?.[id];
    if (typeof text !== 'string' || text === '') {
      throw new Error(`phrases/${lang}.json: no text for "${id}"`);
    }
    out[lang] = text;
  }
  return out;
}

export const QUICK_PHRASES: readonly QuickPhrase[] = deepFreeze(
  ROWS.map(([id, sv, en, ro]) => ({
    id,
    text: { ...extraPhraseTexts(id, PHRASE_TEXT_DATA), sv, en, ro },
  })),
);

/** The phrase in an app language, in English when that language has no phrase texts yet. */
export function phraseText(phrase: QuickPhrase, language: string): string {
  return phrase.text[language] ?? phrase.text.en;
}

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
