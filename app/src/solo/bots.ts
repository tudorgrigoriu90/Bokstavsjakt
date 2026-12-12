import { getDictionary, isDictionaryType, type ContentLang } from '@bokstavsjakt/content';
import { startsWithLetter, type RandomInt } from '@bokstavsjakt/game-core';

import { scoreLocalGame, type LocalGame, type LocalGamePlayer } from './localGame';
import { mathRandomInt, type SoloCategory } from './solo';
import { DEFAULT_GAME_LANGUAGE } from '@/countries';

/**
 * Computer opponents for Öva själv (BJ-218, FR-076). Bots run on the device from the bundled word
 * lists — no network and no AI calls (NFR-COST-3). A level sets how often a bot finds an answer
 * and how rare its words are. The lists have no word frequencies, so rarity is approximated by
 * length: easy bots pick from the shortest words (often the same as yours, so shared points),
 * hard bots from the longest (OQ-74).
 */
export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

export const MAX_BOTS = 5;

interface LevelRule {
  /** Chance (0–1) that the bot answers a category at all. */
  hitRate: number;
  /** The slice of the letter's words, sorted by length, that the bot picks from. */
  from: number;
  to: number;
}

const LEVELS: Record<BotLevel, LevelRule> = {
  easy: { hitRate: 0.45, from: 0, to: 0.25 },
  medium: { hitRate: 0.7, from: 0, to: 1 },
  hard: { hitRate: 0.9, from: 0.5, to: 1 },
};

export interface Bot {
  id: string;
  name: string;
  level: BotLevel;
}

// Names, not words: the same in every language.
const BOT_NAMES = ['Pixel', 'Volt', 'Kuggen', 'Bitte', 'Robo'] as const; // i18n-ignore: bot names

export function makeBots(count: number, level: BotLevel): Bot[] {
  return BOT_NAMES.slice(0, Math.max(0, Math.min(count, MAX_BOTS))).map((name, i) => ({
    id: `bot-${i + 1}`,
    name,
    level,
  }));
}

const cache = new Map<string, string[]>();

/** The list's words for a letter, shortest first, written as a player would (capital first). */
export function botWords(category: SoloCategory, letter: string, lang: ContentLang): string[] {
  const key = `${lang}/${category.dict}/${letter}`;
  let words = cache.get(key);
  if (!words) {
    const bundle = isDictionaryType(category.dict) ? getDictionary(lang, category.dict) : null;
    // Entries are in comparison form; a country with display forms ships the original spelling
    // of the entries whose accents were folded (BJ-425: "Βόλος", not "Βολοσ").
    words = bundle
      ? bundle.entries
          .filter((w) => startsWithLetter(w, letter, lang))
          .map((w) => bundle.display?.[w] ?? w.charAt(0).toLocaleUpperCase(lang) + w.slice(1))
          .sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
      : [];
    cache.set(key, words);
  }
  return words;
}

/** One bot's answer for one category, or '' when it gives up. */
export function botAnswer(
  category: SoloCategory,
  letter: string,
  level: BotLevel,
  rng: RandomInt = mathRandomInt,
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
  words: (c: SoloCategory, l: string, lang: ContentLang) => string[] = botWords,
): string {
  const rule = LEVELS[level];
  if (rng(1000) >= rule.hitRate * 1000) return '';
  const all = words(category, letter, lang);
  const from = Math.floor(all.length * rule.from);
  const to = Math.max(from + 1, Math.ceil(all.length * rule.to));
  const pool = all.slice(from, to);
  if (pool.length === 0) return '';
  return pool[rng(pool.length)] ?? '';
}

export interface BotGame extends LocalGame {
  /** The player's own row. */
  me: LocalGamePlayer;
}

export interface PlayAgainstBotsInput {
  letter: string;
  categories: readonly SoloCategory[];
  answers: readonly string[];
  bots: readonly Bot[];
  lang: ContentLang;
  rng?: RandomInt;
  /** Test hook: a bot's answer for category `i`. */
  answer?: (bot: Bot, i: number, category: SoloCategory) => string;
}

/**
 * A solo round against bots with the normal scoring (PRD §6.7): an answer is valid when it is a
 * known word that starts with the letter (no peer review: bots never report), then unique 10,
 * shared 5, invalid 0 per category.
 */
export function playAgainstBots({
  letter,
  categories,
  answers,
  bots,
  lang,
  rng = mathRandomInt,
  answer = (bot, _i, category) => botAnswer(category, letter, bot.level, rng, lang),
}: PlayAgainstBotsInput): BotGame {
  const game = scoreLocalGame({
    letter,
    categories,
    lang,
    sheets: [
      { id: 'me', name: null, answers },
      ...bots.map((bot) => ({
        id: bot.id,
        name: bot.name,
        answers: categories.map((c, i) => answer(bot, i, c)),
      })),
    ],
  });
  const me = game.players.find((p) => p.id === 'me');
  if (!me) throw new Error('player missing from the ranking');
  return { ...game, me };
}
