import type { PlayerView, RoomSnapshot } from '@bokstavsjakt/protocol';

import type { Translate } from '@/i18n';

export type RoundResult = NonNullable<RoomSnapshot['results']>[number];
export type ResultAnswer = RoundResult['categories'][number]['answers'][number];

/** The round just played (the server sends one RoundResult; the last one wins). */
export function latestResult(snapshot: RoomSnapshot): RoundResult | null {
  const results = snapshot.results ?? [];
  return results[results.length - 1] ?? null;
}

export function playerName(
  t: Translate,
  players: ReadonlyMap<string, PlayerView>,
  userId: string,
): string {
  return players.get(userId)?.nickname ?? t('review.formerPlayer');
}

/** A player's answers in a round as shown on screen ("Stad: Örebro", "Land: –"), for reports. */
export function answersOf(result: RoundResult | null, userId: string): string[] {
  return (result?.categories ?? []).map((c) => {
    const text = c.answers.find((a) => a.userId === userId)?.text;
    return `${c.name}: ${text ? text : '–'}`;
  });
}

/** ▲2 / ▼1 / – and its screen-reader words (arrows are never read as symbols). */
export function rankChange(
  t: Translate,
  rank: number,
  prevRank: number | null,
): { symbol: string; spoken: string } {
  if (prevRank === null || prevRank === rank) {
    return { symbol: '–', spoken: t('a11y.results.same') };
  }
  return prevRank > rank
    ? { symbol: `▲${prevRank - rank}`, spoken: t('a11y.results.up', { count: prevRank - rank }) }
    : { symbol: `▼${rank - prevRank}`, spoken: t('a11y.results.down', { count: rank - prevRank }) };
}

/** Why an answer scored what it did ("unikt", "delat", "fel bokstav", "rapporterad 3/4", …). */
export function answerReason(t: Translate, answer: ResultAnswer, reviewers: number): string {
  if (answer.hostOverride === true) return t('results.reason.hostApproved');
  if (answer.valid) {
    if (answer.points >= 15) return t('results.reason.sole');
    if (answer.points >= 10) return t('results.reason.unique');
    return t('results.reason.shared');
  }
  switch (answer.reason) {
    case 'empty':
      return t('results.reason.empty');
    case 'wrong_letter':
      return t('results.reason.wrongLetter');
    case 'profanity':
      return t('results.reason.profanity');
    case 'host':
      return t('results.reason.host');
    default:
      return t('results.reason.reported', { count: answer.reports, total: reviewers });
  }
}
