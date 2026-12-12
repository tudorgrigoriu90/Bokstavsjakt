/** The text of a room-invite push in one app language (BJ-241, BJ-425). */
export interface PushText {
  readonly title: string;
  /** Used when the inviter's nickname is unknown. */
  readonly friend: string;
  readonly body: (nickname: string, code: string) => string;
}
