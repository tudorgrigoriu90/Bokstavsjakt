import { PlayerViewSchema, ROOM_NICKNAME_MAX, RoomNicknameSchema } from '../src';

/**
 * BJ-387 (audit CORE-5) · A room nickname (profile nickname plus a "#2"…"#50" suffix) is bounded in
 * code points, not UTF-16 units, so an emoji nickname never breaks everyone's snapshot.
 */
const emoji16 = '😀'.repeat(16);

describe('room nicknames (BJ-387)', () => {
  it('16 emoji with "#2" parse; 20 code points is the limit', () => {
    expect(ROOM_NICKNAME_MAX).toBe(20);
    expect(RoomNicknameSchema.safeParse(`${emoji16}#2`).success).toBe(true);
    expect(RoomNicknameSchema.safeParse(`${emoji16}#50`).success).toBe(true);
    expect(RoomNicknameSchema.safeParse(`${emoji16}#500`).success).toBe(true);
    expect(RoomNicknameSchema.safeParse(`${emoji16}#5000`).success).toBe(false);
    expect(RoomNicknameSchema.safeParse('').success).toBe(false);
  });

  it('a player view with an emoji nickname and suffix parses', () => {
    const view = {
      userId: '00000000-0000-4000-8000-000000000001',
      nickname: `${emoji16}#2`,
      avatar: 'av01',
      isHost: false,
      showProBadge: false,
      isConnected: true,
    };
    const r = PlayerViewSchema.safeParse(view);
    expect(r.error?.issues.filter((i) => i.path[0] === 'nickname') ?? []).toEqual([]);
  });
});
