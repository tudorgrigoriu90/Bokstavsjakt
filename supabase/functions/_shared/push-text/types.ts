/** The text of a room-invite and a friend-request push in one app language (BJ-241, BJ-425, BJ-454). */
export interface PushText {
  readonly title: string;
  /** Used when the inviter's nickname is unknown. */
  readonly friend: string;
  readonly body: (nickname: string, code: string) => string;
  /** Friend request (BJ-454). */
  readonly requestTitle: string;
  /** Used when the requester's nickname is unknown. */
  readonly player: string;
  readonly request: (nickname: string) => string;
}
