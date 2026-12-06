import { MAX_REPORT_SNAPSHOT_LENGTH } from '@bokstavsjakt/protocol';

/** Chat lines of the reported player kept in a report (docs/design/18 "Snapshot"). */
export const SNAPSHOT_CHAT_LINES = 10;

export interface SnapshotParts {
  nickname: string;
  /** That player's chat lines in memory, oldest first; only the last 10 are kept. */
  chat?: readonly string[];
  /** That player's answers as shown on screen ("Stad: Örebro"). */
  answers?: readonly string[];
}

/**
 * The `report_player.snapshot` (FR-091): only what is on screen now, never stored elsewhere
 * (FR-083), cut to the server's 2000 characters.
 */
export function reportSnapshot({ nickname, chat = [], answers = [] }: SnapshotParts): string {
  const lines = [`nickname: ${nickname}`];
  const recent = chat.slice(-SNAPSHOT_CHAT_LINES);
  if (recent.length > 0) lines.push(`chat: ${recent.join(' | ')}`);
  if (answers.length > 0) lines.push(`answers: ${answers.join(' | ')}`);
  return lines.join('\n').slice(0, MAX_REPORT_SNAPSHOT_LENGTH);
}
