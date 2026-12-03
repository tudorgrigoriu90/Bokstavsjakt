import { clockOffsetMs, remainingMs, serverTimeMs } from './clock';

const LOCAL = Date.parse('2026-12-03T10:00:00.000Z');

describe('server clock (BJ-159 AC4)', () => {
  it('computes the offset from serverNow', () => {
    expect(clockOffsetMs('2026-12-03T10:00:02.500Z', LOCAL)).toBe(2500);
    expect(clockOffsetMs('2026-12-03T09:59:59.000Z', LOCAL)).toBe(-1000);
    expect(clockOffsetMs('garbage', LOCAL)).toBe(0);
  });

  it('counts down to server deadlines using the offset', () => {
    expect(serverTimeMs(2500, LOCAL)).toBe(LOCAL + 2500);
    // Device 2.5 s behind the server: 10 s on the server clock is 7.5 s here.
    expect(remainingMs('2026-12-03T10:00:10.000Z', 2500, LOCAL)).toBe(7500);
    expect(remainingMs('2026-12-03T09:59:00.000Z', 0, LOCAL)).toBe(0);
    expect(remainingMs(null, 0, LOCAL)).toBeNull();
    expect(remainingMs(undefined, 0, LOCAL)).toBeNull();
    expect(remainingMs('nope', 0, LOCAL)).toBeNull();
  });
});
