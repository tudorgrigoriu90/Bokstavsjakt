import { COUNTRIES, isEuSummerTime, localDate, localDateString, utcOffsetMinutes } from '../src';

const at = (iso: string) => new Date(iso);

describe('country time (BJ-425)', () => {
  it('EU summer time runs from the last Sunday of March to the last Sunday of October, 01:00 UTC', () => {
    expect(isEuSummerTime(at('2026-03-29T00:59:59Z'))).toBe(false);
    expect(isEuSummerTime(at('2026-03-29T01:00:00Z'))).toBe(true);
    expect(isEuSummerTime(at('2026-10-25T00:59:59Z'))).toBe(true);
    expect(isEuSummerTime(at('2026-10-25T01:00:00Z'))).toBe(false);
    expect(isEuSummerTime(at('2027-03-28T01:00:00Z'))).toBe(true);
  });

  it('adds the summer hour to the standard offset of the country', () => {
    expect(utcOffsetMinutes(at('2026-01-01T00:00:00Z'), 'sv')).toBe(60);
    expect(utcOffsetMinutes(at('2026-07-01T00:00:00Z'), 'sv')).toBe(120);
    expect(utcOffsetMinutes(at('2026-01-01T00:00:00Z'), 'ro')).toBe(120);
    expect(utcOffsetMinutes(at('2026-07-01T00:00:00Z'), 'ro')).toBe(180);
  });

  it('gives each country its own calendar day', () => {
    expect(localDate(at('2026-12-31T22:30:00Z'), 'sv')).toEqual({ year: 2026, month: 12, day: 31 });
    expect(localDate(at('2026-12-31T22:30:00Z'), 'ro')).toEqual({ year: 2027, month: 1, day: 1 });
    expect(localDateString(at('2026-12-31T22:30:00Z'), 'ro')).toBe('2027-01-01');
    expect(localDateString(at('2026-03-05T12:00:00Z'), 'sv')).toBe('2026-03-05');
  });

  // The hand-made offset must agree with the IANA time zone the server uses (`at time zone`).
  it.each(COUNTRIES.map((c) => [c.code, c] as const))(
    '%s: the offset rule matches the time zone of the registry all year',
    (_code, country) => {
      const format = new Intl.DateTimeFormat('sv-SE', {
        timeZone: country.timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      for (let t = Date.UTC(2026, 0, 1, 0, 30); t < Date.UTC(2028, 0, 1); t += 3_600_000 * 7) {
        expect([t, localDateString(new Date(t), country)]).toEqual([t, format.format(t)]);
      }
    },
  );
});
