import type { PlayerView, RoomSnapshot } from '@bokstavsjakt/protocol';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Share, StyleSheet } from 'react-native';

import { analytics } from '@/analytics';
import { useToasts } from '@/components/Toast';
import { useRoom } from '@/stores/room';

import { ME, OTHER, stateSnapshot, testPlayer } from '../../../test/room';
import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { LobbyScreen } from './LobbyScreen';

const host = (s: RoomSnapshot) => s;

function lobby(
  over: { players?: PlayerView[]; hostId?: string; maxPlayers?: number; hostIsPro?: boolean } = {},
) {
  const base = stateSnapshot('LOBBY', { round: null });
  const hostId = over.hostId ?? ME;
  const players = (over.players ?? base.players).map((p) => ({
    ...p,
    isHost: p.userId === hostId,
  }));
  return host({
    ...base,
    players,
    room: {
      ...base.room,
      hostId,
      hostIsPro: over.hostIsPro ?? false,
      settings: {
        ...base.room.settings,
        maxPlayers: over.maxPlayers ?? base.room.settings.maxPlayers,
      },
    },
    me: { ...base.me, isHost: hostId === ME },
  });
}

function manyPlayers(n: number): PlayerView[] {
  const me = lobby().players[0] as PlayerView;
  return [
    me,
    ...Array.from({ length: n - 1 }, (_, i) =>
      testPlayer(
        `00000000-0000-4000-8000-${String(i + 100).padStart(12, '0')}`,
        `Spelare ${i + 1}`,
      ),
    ),
  ];
}

function Harness() {
  const data = useRoom((s) => s.data);
  const status = useRoom((s) => s.status);
  return data ? <LobbyScreen data={data} reconnecting={status === 'reconnecting'} /> : null;
}

let handlers: Record<string, (p: unknown) => unknown>;
let replace: jest.SpyInstance;
let push: jest.SpyInstance;

async function open(snapshot: RoomSnapshot, extra: Record<string, (p: unknown) => unknown> = {}) {
  handlers = { list_blocks: () => ({ blocks: [] }), ...extra };
  const fake = fakeSupabase(handlers);
  useRoom.getState().receiveSnapshot(snapshot);
  await render(<Harness />);
  await act(() => Promise.resolve());
  return fake;
}

const toast = () => useToasts.getState().current?.text;
const sagaTwo = () => screen.getByRole('button', { name: /^Saga#2/ });

beforeEach(() => {
  replace = jest.spyOn(router, 'replace').mockImplementation(() => undefined);
  push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
  resetStores();
});

describe('Lobby (BJ-158)', () => {
  it('shows the code, the settings summary, the players and Starta for the host', async () => {
    await open(lobby());
    expect(screen.getByRole('header', { name: 'Rummet' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Rumskod A B C 2 3 4')).toBeOnTheScreen();
    expect(screen.getByText('Spelare 2/10')).toBeOnTheScreen();
    expect(screen.getByLabelText('Saga, du, värd, ansluten')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Saga#2, ansluten' })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Inställningar: 5 omg · 4 kat · 90 s · Snabbfraser/ }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Starta' })).toBeEnabled();
  });

  it('labels a public room (BJ-383) and says nothing for a private one', async () => {
    const base = lobby();
    await open({ ...base, room: { ...base.room, isPublic: true } });
    expect(screen.getByText('Offentligt rum')).toBeOnTheScreen();
  });

  it('shows no public label for a private room', async () => {
    await open(lobby());
    expect(screen.queryByText('Offentligt rum')).toBeNull();
  });

  it('starts the game for the host', async () => {
    const started = stateSnapshot('LETTER_REVEAL', { room: { stateVersion: 99 } });
    const { rpc } = await open(lobby(), { start_game: () => started });
    await fireEvent.press(screen.getByRole('button', { name: 'Starta' }));
    expect(rpc).toHaveBeenCalledWith('start_game', {
      p: { roomId: lobby().room.id, expectedVersion: lobby().room.stateVersion },
    });
    expect(useRoom.getState().data?.snapshot.room.state).toBe('LETTER_REVEAL');
  });

  it('shows start errors as a snackbar', async () => {
    await open(lobby(), {
      start_game: () => {
        throw rpcFailure('not_enough_players');
      },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Starta' }));
    expect(toast()).toBe('Ni behöver vara minst 2.');
  });

  it('needs two players: alone shows the invite prompt and a disabled Starta', async () => {
    await open(lobby({ players: lobby().players.slice(0, 1) }));
    expect(screen.getByText('Bjud in dina vänner!')).toBeOnTheScreen();
    expect(screen.getByTestId('kubi-wink', { includeHiddenElements: true })).toBeOnTheScreen();
    const startButton = screen.getByRole('button', { name: 'Starta' });
    expect(startButton).toBeDisabled();
    expect(startButton.props.accessibilityHint).toBe('Ni behöver vara minst 2 för att starta.');
  });

  it('offers solo practice while the host waits alone (BJ-480)', async () => {
    await open(lobby({ players: lobby().players.slice(0, 1) }));
    expect(
      screen.getByText('Medan du väntar kan du öva solo. Rummet står kvar.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Öva solo medan du väntar' }));
    expect(push).toHaveBeenCalledWith('/solo');
  });

  it('hides solo practice once a second player is in', async () => {
    await open(lobby());
    expect(screen.queryByRole('button', { name: 'Öva solo medan du väntar' })).toBeNull();
  });

  it('shows a guest the waiting text instead of Starta, and no host controls', async () => {
    await open(lobby({ hostId: OTHER }));
    expect(screen.queryByRole('button', { name: 'Starta' })).toBeNull();
    expect(screen.getByText('Väntar på att Saga#2 startar…')).toBeOnTheScreen();
    expect(screen.getByText('5 omg · 4 kat · 90 s · Snabbfraser')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Saga#2, värd/ }));
    const sheet = screen.getByTestId('player-sheet');
    expect(within(sheet).queryByRole('button', { name: 'Gör till värd' })).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'Tysta' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Fler val' }));
    const menu = screen.getByTestId('lobby-menu');
    expect(within(menu).queryByRole('button', { name: 'Stäng rummet' })).toBeNull();
  });

  it('respects the Pro badge opt-out and shows disconnected players in words', async () => {
    const [me, other] = lobby().players as [PlayerView, PlayerView];
    await open(
      lobby({
        players: [
          { ...me, showProBadge: true },
          { ...other, isConnected: false, showProBadge: false },
        ],
      }),
    );
    expect(screen.getByLabelText('Saga, du, värd, Pro, ansluten')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Saga#2, frånkopplad' })).toBeOnTheScreen();
    expect(screen.getByText('Frånkopplad')).toBeOnTheScreen();
    expect(screen.getAllByText('Pro')).toHaveLength(1);
  });

  it('virtualises 50 players with compact rows', async () => {
    await open(lobby({ players: manyPlayers(50), maxPlayers: 50, hostIsPro: true }));
    expect(screen.getByText('Spelare 50/50')).toBeOnTheScreen();
    expect(screen.queryAllByLabelText(/^Spelare \d+, ansluten$/).length).toBeLessThan(49);
    expect(StyleSheet.flatten(screen.getByTestId(`player-${ME}`).props.style)).toMatchObject({
      height: 48,
    });
    expect(screen.queryByText(/Med Pro/)).toBeNull();
  });

  it('tells a free host the room is full with the calm Pro note', async () => {
    await open(lobby({ players: manyPlayers(6), maxPlayers: 6 }));
    expect(screen.getByText('Rummet är fullt (6). Med Pro: upp till 50.')).toBeOnTheScreen();
  });

  it('shares the https invite link and toggles the QR code', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await open(lobby());
    await fireEvent.press(screen.getByRole('button', { name: 'Dela' }));
    expect(share).toHaveBeenCalledWith({
      message: 'Spela Kubi med mig! Kod ABC234: https://kubi.nytta-ai.se/r/ABC234',
    });
    expect(screen.queryByLabelText('QR-kod för rum ABC234')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'QR-kod' }));
    expect(screen.getByLabelText('QR-kod för rum ABC234')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Dölj QR-kod' }));
    expect(screen.queryByLabelText('QR-kod för rum ABC234')).toBeNull();
  });

  it('survives a dismissed or failing share sheet', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('no share'));
    await open(lobby());
    await fireEvent.press(screen.getByRole('button', { name: 'Dela' }));
    expect(screen.getByRole('header', { name: 'Rummet' })).toBeOnTheScreen();
  });

  it('opens the settings edit from the summary and the menu', async () => {
    await open(lobby());
    await fireEvent.press(screen.getByRole('button', { name: /^Inställningar: / }));
    expect(push).toHaveBeenCalledWith(`/room/${lobby().room.id}/settings`);
    await fireEvent.press(screen.getByRole('button', { name: 'Fler val' }));
    await fireEvent.press(
      within(screen.getByTestId('lobby-menu')).getByRole('button', { name: 'Inställningar' }),
    );
    expect(push).toHaveBeenCalledTimes(2);
  });

  it('kicks with an optional 10-minute ban after confirming', async () => {
    const { rpc } = await open(lobby(), {
      kick_player: () => lobby({ players: lobby().players.slice(0, 1) }),
    });
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', {
        name: 'Ta bort från rummet',
      }),
    );
    expect(screen.getByRole('header', { name: 'Ta bort Saga#2 från rummet?' })).toBeOnTheScreen();
    await fireEvent(
      screen.getByRole('switch', { name: 'Spärra i 10 minuter' }),
      'valueChange',
      true,
    );
    const buttons = screen.getAllByRole('button', { name: 'Ta bort från rummet' });
    await fireEvent.press(buttons[buttons.length - 1] as never);
    expect(rpc).toHaveBeenCalledWith('kick_player', {
      p: { roomId: lobby().room.id, userId: OTHER, ban: true },
    });
    expect(toast()).toBe('Saga#2 togs bort.');
    expect(screen.getByText('Spelare 1/10')).toBeOnTheScreen();
  });

  it('cancels a confirmation without calling the server', async () => {
    const { rpc } = await open(lobby());
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Gör till värd' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Avbryt' }));
    expect(rpc).not.toHaveBeenCalledWith('transfer_host', expect.anything());
  });

  it('transfers the host and announces the new host', async () => {
    const transferred = lobby({ hostId: OTHER });
    transferred.room.stateVersion += 1;
    await open(lobby(), { transfer_host: () => transferred });
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Gör till värd' }),
    );
    expect(
      screen.getByRole('header', { name: 'Göra Saga#2 till värd? Du blir vanlig spelare.' }),
    ).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Gör till värd' });
    await fireEvent.press(buttons[buttons.length - 1] as never);
    expect(toast()).toBe('Saga#2 är ny värd.');
    expect(screen.queryByRole('button', { name: 'Starta' })).toBeNull();
    expect(screen.getByText('Väntar på att Saga#2 startar…')).toBeOnTheScreen();
  });

  it('closes the room for everyone after confirming', async () => {
    const { rpc } = await open(lobby(), { close_room: () => ({ ok: true }) });
    await fireEvent.press(screen.getByRole('button', { name: 'Fler val' }));
    await fireEvent.press(
      within(screen.getByTestId('lobby-menu')).getByRole('button', { name: 'Stäng rummet' }),
    );
    expect(screen.getByRole('header', { name: 'Stänga rummet för alla?' })).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Stäng rummet' });
    await fireEvent.press(buttons[buttons.length - 1] as never);
    expect(rpc).toHaveBeenCalledWith('close_room', { p: { roomId: lobby().room.id } });
    expect(replace).toHaveBeenCalledWith('/');
    expect(useRoom.getState().data).toBeNull();
  });

  it('leaves from the back button and the menu; a failure keeps you in the room', async () => {
    let fail = true;
    await open(lobby(), {
      leave_room: () => {
        if (fail) throw rpcFailure('network');
        return { ok: true };
      },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Lämna rummet' }));
    expect(screen.getByRole('header', { name: 'Lämna rummet?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Lämna rummet' }).at(-1) as never);
    expect(replace).not.toHaveBeenCalled();
    expect(toast()).toBe('Något gick fel. Försök igen.');
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Fler val' }));
    await fireEvent.press(
      within(screen.getByTestId('lobby-menu')).getByRole('button', { name: 'Lämna rummet' }),
    );
    await fireEvent.press(screen.getAllByRole('button', { name: 'Lämna rummet' }).at(-1) as never);
    expect(replace).toHaveBeenCalledWith('/');
  });

  it('dismisses the menu, the player sheet and dialogs from the scrim', async () => {
    await open(lobby());
    await fireEvent.press(screen.getByRole('button', { name: 'Fler val' }));
    await fireEvent.press(screen.getByTestId('lobby-menu-scrim', { includeHiddenElements: true }));
    expect(screen.queryByTestId('lobby-menu')).toBeNull();
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      screen.getByTestId('player-sheet-scrim', { includeHiddenElements: true }),
    );
    expect(screen.queryByTestId('player-sheet')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Lämna rummet' }));
    await fireEvent.press(screen.getByTestId('dialog-scrim', { includeHiddenElements: true }));
    expect(screen.queryByRole('header', { name: 'Lämna rummet?' })).toBeNull();
  });

  it('shows the reconnecting banner', async () => {
    await open(lobby());
    await act(() => useRoom.getState().setStatus('reconnecting'));
    expect(screen.getByText('Ansluter… Dina svar är sparade.')).toBeOnTheScreen();
  });
});

describe('Lobby moderation (BJ-158, FR-091/092)', () => {
  it('mutes and unmutes a player', async () => {
    const calls: unknown[] = [];
    await open(lobby(), {
      set_block: (p) => {
        calls.push(p);
        return { ok: true };
      },
    });
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Tysta' }),
    );
    expect(toast()).toBe('Saga#2 är tystad. Du ser inte deras chatt.');
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Sluta tysta' }),
    );
    expect(toast()).toBe('Saga#2 är inte tystad längre.');
    expect(calls).toEqual([
      { userId: OTHER, kind: 'mute' },
      { userId: OTHER, kind: null },
    ]);
  });

  it('blocks after confirming and shows the reverse action for a known block', async () => {
    await open(lobby(), {
      list_blocks: () => ({ blocks: [] }),
      set_block: () => ({ ok: true }),
    });
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Blockera' }),
    );
    expect(screen.getByRole('header', { name: /^Blockera Saga#2\?/ })).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Blockera' }).at(-1) as never);
    expect(toast()).toBe('Saga#2 är blockerad.');
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', {
        name: 'Ta bort blockering',
      }),
    );
    expect(toast()).toBe('Saga#2 är inte blockerad längre.');
  });

  it('reads existing blocks and reports a failing change', async () => {
    await open(lobby(), {
      list_blocks: () => ({ blocks: [{ userId: OTHER, nickname: 'Saga#2', kind: 'mute' }] }),
      set_block: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Sluta tysta' }),
    );
    expect(toast()).toBe('Lugn i stormen! Vänta en stund och försök igen.');
  });

  it('reports a player with a reason, optionally blocking too', async () => {
    const track = jest.spyOn(analytics, 'track');
    const reports: unknown[] = [];
    const blocks: unknown[] = [];
    await open(lobby(), {
      report_player: (p) => {
        reports.push(p);
        return { ok: true };
      },
      set_block: (p) => {
        blocks.push(p);
        return { ok: true };
      },
    });
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Rapportera' }),
    );
    const sheet = screen.getByTestId('report-sheet');
    expect(within(sheet).getByRole('header', { name: 'Rapportera Saga#2' })).toBeOnTheScreen();
    expect(within(sheet).getByRole('button', { name: 'Skicka' })).toBeDisabled();
    await fireEvent.press(within(sheet).getByRole('radio', { name: 'Olämpligt smeknamn' }));
    expect(within(sheet).getByRole('radio', { name: 'Olämpligt smeknamn' })).toBeChecked();
    await fireEvent(
      within(sheet).getByRole('switch', { name: 'Blockera Saga#2 också' }),
      'valueChange',
      true,
    );
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Skicka' }));
    expect(reports).toEqual([
      {
        targetId: OTHER,
        reason: 'nickname',
        roomId: lobby().room.id,
        snapshot: 'nickname: Saga#2',
      },
    ]);
    expect(blocks).toEqual([{ userId: OTHER, kind: 'block' }]);
    expect(track).toHaveBeenCalledWith('report_sent', { reason: 'nickname' });
    expect(toast()).toBe('Tack! Vi tittar på det.');
    expect(screen.queryByTestId('report-sheet')).toBeNull();
  });

  it('explains the daily report limit and other failures', async () => {
    let code = 'rate_limited';
    await open(lobby(), {
      report_player: () => {
        throw rpcFailure(code);
      },
    });
    await fireEvent.press(sagaTwo());
    await fireEvent.press(
      within(screen.getByTestId('player-sheet')).getByRole('button', { name: 'Rapportera' }),
    );
    const sheet = screen.getByTestId('report-sheet');
    await fireEvent.press(within(sheet).getByRole('radio', { name: 'Beteende' }));
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Skicka' }));
    expect(toast()).toBe('Du har skickat många rapporter idag. Försök igen i morgon.');
    code = 'invalid_payload';
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Skicka' }));
    expect(toast()).toBe('Något gick fel. Försök igen.');
    await fireEvent.press(
      screen.getByTestId('report-sheet-scrim', { includeHiddenElements: true }),
    );
    expect(screen.queryByTestId('report-sheet')).toBeNull();
  });

  it('shows the room country and explains a room from another country (BJ-359)', async () => {
    await open(lobby());
    expect(screen.getByLabelText('Rummet spelas i Sverige')).toBeOnTheScreen();
    expect(screen.queryByText(/Det här rummet är från/)).toBeNull();
    expect(screen.queryByText(/Diakritiska tecken/)).toBeNull();
  });

  it('a Romanian room tells a Swedish player and says diacritics are optional', async () => {
    const base = lobby();
    await open({
      ...base,
      room: { ...base.room, settings: { ...base.room.settings, language: 'ro' } },
    });
    expect(screen.getByLabelText('Rummet spelas i Rumänien')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Det här rummet är från Rumänien: bokstäver, kategorier och svar gäller där.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Diakritiska tecken behövs inte: ș = s, ț = t, ă = a.'),
    ).toBeOnTheScreen();
  });
});
