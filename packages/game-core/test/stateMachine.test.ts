import stopRule from '../test-vectors/stop-rule.json';
import vectors from '../test-vectors/state-machine.json';
import {
  canPressStop,
  GRACE_PERIOD_MS,
  IDLE_CLOSE_MS,
  nextState,
  ROOM_EVENTS,
  ROOM_STATES,
  STOP_RULES,
  type RoomEvent,
  type RoomState,
  type StopRule,
  type TransitionContext,
} from '../src';

describe('state-machine vectors', () => {
  it.each(vectors.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(
        nextState(
          input.state as RoomState,
          input.event as RoomEvent,
          input.ctx as TransitionContext,
        ),
      ).toEqual(expected);
    },
  );

  it('enumerates every state × event pair', () => {
    const pairs = new Set(vectors.cases.map((c) => `${c.input.state}/${c.input.event}`));
    for (const s of ROOM_STATES) for (const e of ROOM_EVENTS) expect(pairs).toContain(`${s}/${e}`);
  });

  it('allows exactly the transitions of the PRD §6.9 diagram', () => {
    const allowed = new Set(
      vectors.cases
        .filter((c) => c.expected.ok)
        .map((c) => `${c.input.state}→${(c.expected as { state: string }).state}`),
    );
    expect([...allowed].sort()).toEqual(
      [
        'LOBBY→LETTER_REVEAL',
        'LETTER_REVEAL→ANSWERING',
        'ANSWERING→COLLECTING',
        'COLLECTING→VALIDATING',
        'VALIDATING→VALIDATING',
        'VALIDATING→ROUND_RESULTS',
        'ROUND_RESULTS→LETTER_REVEAL',
        'ROUND_RESULTS→GAME_OVER',
        'GAME_OVER→LOBBY',
        'LOBBY→CLOSED',
        'GAME_OVER→CLOSED',
      ].sort(),
    );
  });
});

describe('timing constants', () => {
  it('has a 3 s grace period and a 30 min idle close', () => {
    expect(GRACE_PERIOD_MS).toBe(3000);
    expect(IDLE_CLOSE_MS).toBe(1_800_000);
  });
});

describe('stop-rule vectors', () => {
  it('covers every rule', () => {
    expect(new Set(stopRule.cases.map((c) => c.input.rule))).toEqual(new Set(STOP_RULES));
  });

  it.each(stopRule.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(canPressStop(input.rule as StopRule, input.filled, input.total)).toBe(expected);
    },
  );
});
