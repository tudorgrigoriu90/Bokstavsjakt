import { formatTime, parseTime, shiftTime, stockholmDate } from './time';

describe('time helpers', () => {
  it('parses valid HH:MM and rejects the rest', () => {
    expect(parseTime('18:00')).toBe(1080);
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('23:59')).toBe(1439);
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('7:30')).toBeNull();
    expect(parseTime('')).toBeNull();
  });

  it('formats and wraps around midnight', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(1080)).toBe('18:00');
    expect(formatTime(-15)).toBe('23:45');
    expect(formatTime(1440 + 5)).toBe('00:05');
  });

  it('shifts with wrap and falls back on bad input', () => {
    expect(shiftTime('23:45', 15)).toBe('00:00');
    expect(shiftTime('00:00', -60)).toBe('23:00');
    expect(shiftTime('bad', 60)).toBe('19:00');
    expect(shiftTime('bad', 0, '07:00')).toBe('07:00');
  });

  it('uses the Stockholm calendar day, not UTC', () => {
    expect(stockholmDate(new Date('2026-12-02T22:30:00Z'))).toBe('2026-12-02');
    expect(stockholmDate(new Date('2026-12-02T23:30:00Z'))).toBe('2026-12-03');
    expect(stockholmDate(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
  });
});
