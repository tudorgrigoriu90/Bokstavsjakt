import { Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { useToasts } from '@/components/Toast';
import { useAnswers } from '@/stores/answers';
import { useRoom } from '@/stores/room';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { ME, NEWCOMER, OTHER, ROOM_ID, roomEvent, stateSnapshot } from '../../../test/room';
import type { ReviewGroup } from './ReviewCard';
import { FLASH_MS } from './OutcomeFlash';
import { Validation } from './Validation';

const NOW = Date.parse('2026-12-01T18:02:00.000Z');
const ROUND_ID = 'c2d3e4f5-a6b7-4c8d-9e0f-1a2b3c4d5e6f';
const GHOST = '11111111-2222-4333-8444-555555555555';

const group = (over: Partial<ReviewGroup> & { key: string }): ReviewGroup => ({
  display: over.key,
  userIds: [OTHER],
  knownWord: false,
  autoInvalid: null,
  outcome: null,
  ...over,
});

const GROUPS: ReviewGroup[] = [
  group({ key: 'örebro', display: 'Örebro', userIds: [ME, OTHER], knownWord: true }),
  group({ key: 'ölstad', display: 'Ölstad', userIds: [OTHER] }),
  group({ key: 'oslo', display: 'Oslo', userIds: [NEWCOMER], autoInvalid: 'wrong_letter' }),
  group({ key: '****#1', display: '****', userIds: [GHOST], autoInvalid: 'profanity' }),
  group({
    key: 'östra',
    display: 'Östra',
    userIds: [OTHER, NEWCOMER, GHOST, ME, '22222222-3333-4444-8555-666666666666'],
  }),
];

function validating(
  over: { reviewTimer?: 0 | 10 | 20 | 30; isHost?: boolean; done?: boolean } = {},
) {
  const base = stateSnapshot('VALIDATING');
  return stateSnapshot('VALIDATING', {
    serverNow: new Date(NOW).toISOString(),
    room: { settings: { ...base.room.settings, reviewTimer: over.reviewTimer ?? 20 } },
    me: { isHost: over.isHost ?? true, reviewDoneForCurrent: over.done ?? false },
    round: {
      reviewCategoryIndex: 0,
      reviewDeadlineAt: new Date(NOW + 20_000).toISOString(),
      reviewDoneCount: 1,
      eligibleReviewers: 3,
    },
  });
}

async function show(
  handlers: Record<string, (p: unknown) => unknown> = {},
  snapshot = validating(),
) {
  const fake = fakeSupabase({
    get_review: () => ({ categoryIndex: 0, groups: GROUPS }),
    set_report: () => ({ ok: true }),
    ...handlers,
  });
  const view = await render(<Validation snapshot={snapshot} clockOffsetMs={0} />);
  await screen.findByText('Örebro');
  return { fake, view };
}

const toggle = (text: string) => screen.getByRole('switch', { name: `Rapportera ${text}` });

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => {
  jest.useRealTimers();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
  resetStores();
});

describe('Validation (BJ-183)', () => {
  it('shows the category header, grouped answers, badges and the done counter', async () => {
    const { fake } = await show();
    expect(fake.rpc).toHaveBeenCalledWith('get_review', {
      p: { roomId: ROOM_ID, roundId: ROUND_ID, categoryIndex: 0 },
    });
    expect(screen.getByRole('header', { name: 'Stad 1/4' })).toBeOnTheScreen();
    expect(screen.getByTestId('time-left')).toHaveTextContent('0:20');
    expect(screen.getByText('Tryck på svar som inte räknas.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Örebro, av Saga och Saga#2, känt ord')).toBeOnTheScreen();
    expect(screen.getByText('×2')).toBeOnTheScreen();
    expect(screen.getByText('Känt ord')).toBeOnTheScreen();
    expect(screen.getAllByText('(ditt svar)')).toHaveLength(2);
    expect(screen.getByText('Fel bokstav')).toBeOnTheScreen();
    expect(screen.getByText('Dolt ord')).toBeOnTheScreen();
    expect(screen.getByLabelText('Dolt ord, av Tidigare spelare')).toBeOnTheScreen();
    expect(screen.getByText('+2')).toBeOnTheScreen();
    expect(screen.getByText('1/3 klara')).toBeOnTheScreen();
  });

  it('links each answer to a Google search in the room language, never a masked one (BJ-417)', async () => {
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(GROUPS.length - 1);
    await fireEvent.press(
      screen.getByRole('link', { name: 'Sök Ölstad på Google (öppnas i en ny flik)' }),
    );
    expect(spy).toHaveBeenCalledWith('https://www.google.com/search?q=Stad%20%C3%96lstad&hl=sv');
    expect(screen.queryByRole('link', { name: /Dolt ord|\*\*\*\*/ })).toBeNull();
  });

  it('offers Rapportera only on others’ valid answers', async () => {
    await show();
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(toggle('Ölstad')).toBeOnTheScreen();
    expect(screen.queryByRole('switch', { name: 'Rapportera Örebro' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Rapportera Oslo' })).toBeNull();
  });

  it('toggles reports and sends them in one submit_reviews on Klar', async () => {
    const { fake } = await show({ submit_reviews: () => ({ doneCount: 2, eligible: 3 }) });
    await fireEvent.press(toggle('Ölstad'));
    expect(toggle('Ölstad')).toBeChecked();
    expect(screen.getByText(/Rapporterad/)).toBeOnTheScreen();
    await fireEvent.press(toggle('Ölstad'));
    expect(toggle('Ölstad')).not.toBeChecked();
    await fireEvent.press(toggle('Ölstad'));
    await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));
    expect(fake.rpc).toHaveBeenCalledWith('submit_reviews', {
      p: { roomId: ROOM_ID, roundId: ROUND_ID, categoryIndex: 0, reportedUserIds: [OTHER] },
    });
    expect(screen.getByText('Väntar på de andra… (2/3)')).toBeOnTheScreen();
    expect(screen.getByText('2/3 klara')).toBeOnTheScreen();
    expect(toggle('Ölstad')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Klar' })).toBeNull();
  });

  it('sends every tap at once with set_report (BJ-375)', async () => {
    const { fake } = await show();
    const taps = () => fake.rpc.mock.calls.filter(([n]) => n === 'set_report');
    await fireEvent.press(toggle('Ölstad'));
    await fireEvent.press(toggle('Ölstad'));
    const p = { roomId: ROOM_ID, roundId: ROUND_ID, categoryIndex: 0, userId: OTHER };
    expect(taps()).toEqual([
      ['set_report', { p: { ...p, reported: true } }],
      ['set_report', { p: { ...p, reported: false } }],
    ]);
  });

  it('undoes a tap the server refused and says why (BJ-375)', async () => {
    await show({
      set_report: () => {
        throw rpcFailure('wrong_state');
      },
    });
    await fireEvent.press(toggle('Ölstad'));
    expect(toggle('Ölstad')).not.toBeChecked();
    expect(useToasts.getState().current).not.toBeNull();
  });

  it('a refused tap on a category that just closed is ignored (BJ-375)', async () => {
    await show({
      set_report: () => {
        throw rpcFailure('too_late');
      },
    });
    await fireEvent.press(toggle('Ölstad'));
    expect(useToasts.getState().current).toBeNull();
  });

  it('takes the coalesced counter from review_progress (jumps, never back)', async () => {
    const snapshot = validating();
    fakeSupabase({ get_review: () => ({ categoryIndex: 0, groups: GROUPS }) });
    useRoom.getState().receiveSnapshot(snapshot);
    function Live() {
      const data = useRoom((s) => s.data);
      return data ? <Validation snapshot={data.snapshot} clockOffsetMs={0} /> : null;
    }
    await render(<Live />);
    await screen.findByText('Örebro');
    const v = snapshot.room.stateVersion;
    await act(async () => {
      useRoom
        .getState()
        .receiveEvent(
          roomEvent('review_progress', v, { categoryIndex: 0, doneCount: 3, eligible: 3 }),
        );
    });
    expect(screen.getByText('3/3 klara')).toBeOnTheScreen();
  });

  it('locks when the screen already closed (too_late) and toasts other errors', async () => {
    let code = 'rate_limited';
    await show({
      submit_reviews: () => {
        throw rpcFailure(code);
      },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));
    expect(useToasts.getState().current?.text).toBe(
      'Lugn i stormen! Vänta en stund och försök igen.',
    );
    code = 'too_late';
    await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));
    expect(screen.getByText('Väntar på de andra… (1/3)')).toBeOnTheScreen();
  });

  it('shows the done state from the snapshot after a reconnect', async () => {
    await show({}, validating({ done: true }));
    expect(screen.getByText('Väntar på de andra… (1/3)')).toBeOnTheScreen();
  });

  it('"Värden går vidare": no timer, the host moves on after Klar', async () => {
    const next = stateSnapshot('VALIDATING', { room: { stateVersion: 20 } });
    const { fake } = await show(
      { submit_reviews: () => ({ doneCount: 1, eligible: 3 }), advance_room: () => next },
      validating({ reviewTimer: 0 }),
    );
    expect(screen.queryByTestId('time-left')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Klar' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa kategori' }));
    expect(fake.rpc).toHaveBeenCalledWith('advance_room', {
      p: { roomId: ROOM_ID, expectedVersion: 12 },
    });
    expect(useRoom.getState().data?.snapshot.room.stateVersion).toBe(20);
  });

  it('host advance failure shows a toast', async () => {
    await show(
      {
        advance_room: () => {
          throw rpcFailure('not_host');
        },
      },
      validating({ reviewTimer: 0, done: true }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Nästa kategori' }));
    expect(useToasts.getState().current?.text).toBe('Bara värden kan göra det.');
  });

  it('guests wait for the host in "Värden går vidare"', async () => {
    await show({}, validating({ reviewTimer: 0, isHost: false, done: true }));
    expect(screen.getByText('Värden går vidare när alla är klara.')).toBeOnTheScreen();
  });

  it('loading, empty and error states', async () => {
    let calls = 0;
    let reject: (e: unknown) => void = () => undefined;
    fakeSupabase({
      get_review: () => {
        calls += 1;
        if (calls === 1) return new Promise((_r, j) => (reject = j));
        return { categoryIndex: 0, groups: [] };
      },
    });
    await render(<Validation snapshot={validating()} clockOffsetMs={0} />);
    expect(screen.getByTestId('review-loading')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Klar' })).toBeDisabled();
    await act(async () => reject(rpcFailure('answers_hidden')));
    expect(screen.getByText('Svaren visas när omgången är slut.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Ingen svarade i den här kategorin.')).toBeOnTheScreen();
  });

  it('ignores an answer for a screen that is gone and copes without a round', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    let reject: (v: unknown) => void = () => undefined;
    fakeSupabase({ get_review: () => new Promise((r, j) => ((resolve = r), (reject = j))) });
    const view = await render(<Validation snapshot={validating()} clockOffsetMs={0} />);
    await view.unmount();
    await act(async () => resolve({ categoryIndex: 0, groups: [] }));
    await act(async () => reject(rpcFailure('network')));
    await render(
      <Validation snapshot={stateSnapshot('VALIDATING', { round: null })} clockOffsetMs={0} />,
    );
    expect(screen.getByText('0/0 klara')).toBeOnTheScreen();
  });

  it('shows no Pro or store text (FR-124)', async () => {
    await show();
    expect(screen.queryByText(/Pro|Butik|Köp/)).toBeNull();
  });
});

describe('outcome flash after each category (BJ-183 AC4)', () => {
  const closed: ReviewGroup[] = [
    group({ key: 'örebro', display: 'Örebro', outcome: { valid: true, reports: 0 } }),
    group({ key: 'ölstad', display: 'Ölstad', outcome: { valid: false, reports: 3 } }),
    group({ key: 'kiruna', display: 'Kiruna', outcome: { valid: false, reports: 1 } }),
  ];

  async function second(handlers: Record<string, (p: unknown) => unknown> = {}) {
    const snap = validating();
    const round = snap.round;
    if (!round) throw new Error('no round');
    fakeSupabase({
      get_review: (p) =>
        (p as { categoryIndex: number }).categoryIndex === 0
          ? { categoryIndex: 0, groups: closed }
          : { categoryIndex: 1, groups: GROUPS },
      ...handlers,
    });
    const at1 = { ...snap, round: { ...round, reviewCategoryIndex: 1 } };
    return render(<Validation snapshot={at1} clockOffsetMs={0} />);
  }

  it('shows the closed category’s outcome with icon and words, then fades out', async () => {
    await second();
    const flash = await screen.findByTestId('outcome-flash');
    expect(flash).toBeOnTheScreen();
    expect(screen.getByText('Stad: 1 giltigt, 2 ogiltiga')).toBeOnTheScreen();
    expect(screen.getByLabelText('Örebro: giltigt')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ölstad: ogiltigt, 3 rapporter')).toBeOnTheScreen();
    expect(screen.getByLabelText('Kiruna: ogiltigt, 1 rapport')).toBeOnTheScreen();
    expect(screen.getAllByText('✕')).not.toHaveLength(0);
    await act(async () => {
      jest.advanceTimersByTime(FLASH_MS);
    });
    expect(screen.queryByTestId('outcome-flash')).toBeNull();
  });

  it('closes on tap', async () => {
    await second();
    await screen.findByTestId('outcome-flash');
    await fireEvent.press(screen.getByRole('button', { name: 'Stäng' }));
    expect(screen.queryByTestId('outcome-flash')).toBeNull();
  });

  it('lists invalid answers first and folds the rest into "+N till"', async () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      group({ key: `k${i}`, display: `Ord${i}`, outcome: { valid: i !== 6, reports: 0 } }),
    );
    await second({ get_review: () => ({ categoryIndex: 0, groups: many }) });
    await screen.findByTestId('outcome-flash');
    expect(screen.getByLabelText('Ord6: ogiltigt')).toBeOnTheScreen();
    expect(screen.getByText('+3 till')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Ord5: giltigt')).toBeNull();
  });

  it('shows nothing for the first category, an open category or a failed fetch', async () => {
    const { fake } = await show();
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('outcome-flash')).toBeNull();
    await second({ get_review: () => ({ categoryIndex: 0, groups: GROUPS }) });
    await act(async () => undefined);
    expect(screen.queryByTestId('outcome-flash')).toBeNull();
    await second({
      get_review: (p) => {
        if ((p as { categoryIndex: number }).categoryIndex === 0) throw rpcFailure('unknown');
        return { categoryIndex: 1, groups: GROUPS };
      },
    });
    await act(async () => undefined);
    expect(screen.queryByTestId('outcome-flash')).toBeNull();
  });
});

describe('host override (BJ-184)', () => {
  const PAIR = group({ key: 'kalmar', display: 'Kalmar', userIds: [OTHER, NEWCOMER] });

  function overrideRoom(over: { isHost?: boolean; hostOverride?: boolean; done?: boolean } = {}) {
    const snap = validating({ isHost: over.isHost ?? true, done: over.done ?? false });
    return {
      ...snap,
      room: {
        ...snap.room,
        settings: { ...snap.room.settings, hostOverride: over.hostOverride ?? true },
      },
    };
  }

  const overrides = (rpc: jest.Mock) => rpc.mock.calls.filter(([n]) => n === 'host_override');

  it('lets the host approve, reject and clear a disputed answer, even after Klar', async () => {
    const { fake } = await show(
      {
        get_review: () => ({ categoryIndex: 0, groups: GROUPS }),
        host_override: () => ({ ok: true }),
      },
      overrideRoom({ done: true }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Godkänn Ölstad' }));
    expect(overrides(fake.rpc)).toEqual([
      [
        'host_override',
        { p: { roomId: ROOM_ID, roundId: ROUND_ID, categoryIndex: 0, userId: OTHER, valid: true } },
      ],
    ]);
    expect(screen.getByRole('button', { name: 'Godkänn Ölstad' })).toBeSelected();
    expect(screen.getByText('Värden godkände')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Underkänn Ölstad' }));
    expect(overrides(fake.rpc)[1]?.[1]).toMatchObject({ p: { valid: false } });
    expect(screen.getByText('Värden underkände')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Underkänn Ölstad' }));
    expect(overrides(fake.rpc)[2]?.[1]).toMatchObject({ p: { valid: null } });
    expect(screen.queryByText('Värden underkände')).toBeNull();
  });

  it('overrides every player behind a shared answer', async () => {
    const { fake } = await show(
      {
        get_review: () => ({ categoryIndex: 0, groups: [...GROUPS, PAIR] }),
        host_override: () => ({ ok: true }),
      },
      overrideRoom(),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Underkänn Kalmar' }));
    expect(overrides(fake.rpc).map(([, a]) => (a as { p: { userId: string } }).p.userId)).toEqual([
      OTHER,
      NEWCOMER,
    ]);
  });

  it('is offered only to the host, only with the setting, never on own or auto-invalid answers', async () => {
    await show({}, overrideRoom());
    expect(screen.getByRole('button', { name: 'Godkänn Ölstad' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Godkänn Örebro' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Godkänn Oslo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Godkänn ****' })).toBeNull();
    await show({}, overrideRoom({ isHost: false }));
    expect(screen.queryByRole('button', { name: 'Godkänn Ölstad' })).toBeNull();
    await show({}, overrideRoom({ hostOverride: false }));
    expect(screen.queryByRole('button', { name: 'Godkänn Ölstad' })).toBeNull();
  });

  it('undoes the choice and explains a refused override', async () => {
    await show(
      {
        host_override: () => {
          throw rpcFailure('wrong_state');
        },
      },
      overrideRoom(),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Godkänn Ölstad' }));
    await act(async () => undefined);
    expect(screen.getByRole('button', { name: 'Godkänn Ölstad' })).not.toBeSelected();
    expect(screen.queryByText('Värden godkände')).toBeNull();
    expect(useToasts.getState().current?.text).toBe('Spelet har redan gått vidare.');
  });
});

describe('lost submission (BJ-374, APP-3)', () => {
  it('says when my answers arrived too late', async () => {
    const snap = validating();
    useAnswers.setState({ roomId: ROOM_ID, roundId: snap.round?.id ?? null, status: 'too_late' });
    await show({}, snap);
    expect(
      screen.getByText('Dina svar kom fram för sent och räknas inte i den här omgången.'),
    ).toBeOnTheScreen();
  });

  it('says nothing for a submission of another round', async () => {
    useAnswers.setState({ roomId: ROOM_ID, roundId: 'other', status: 'failed' });
    await show();
    expect(screen.queryByTestId('lost-submission')).toBeNull();
  });
});
