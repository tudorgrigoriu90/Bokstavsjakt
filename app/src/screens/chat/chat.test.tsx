import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { useToasts } from '@/components/Toast';
import { useRoom } from '@/stores/room';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { ME, OTHER, ROOM_ID, roomEvent, stateSnapshot } from '../../../test/room';
import { ChatPanel } from './ChatPanel';
import { ReactionBar } from './ReactionBar';

const BLOCKED = '11111111-2222-4333-8444-555555555555';

function lobby(chatMode: 'off' | 'phrases' | 'free' = 'phrases') {
  const base = stateSnapshot('LOBBY', { round: null });
  return stateSnapshot('LOBBY', {
    round: null,
    room: { settings: { ...base.room.settings, chatMode } },
  });
}

function say(userId: string, body: { text?: string; phraseId?: string }, at = 0) {
  const snap = useRoom.getState().data?.snapshot;
  const v = snap?.room.stateVersion ?? 0;
  useRoom.getState().receiveEvent(
    roomEvent('chat', v, {
      userId,
      text: body.text ?? null,
      phraseId: body.phraseId ?? null,
      sentAt: new Date(Date.UTC(2026, 11, 1, 18, 0, at)).toISOString(),
    }),
  );
}

async function show(
  mode: 'off' | 'phrases' | 'free' = 'phrases',
  handlers: Record<string, (p: unknown) => unknown> = {},
  ageConfirmed = true,
) {
  useSession.setState({ profile: testProfile({ ageConfirmed }) });
  const fake = fakeSupabase({
    list_blocks: () => ({ blocks: [{ userId: BLOCKED, nickname: 'Troll', kind: 'mute' }] }),
    send_chat: () => ({ ok: true }),
    ...handlers,
  });
  const snap = lobby(mode);
  useRoom.getState().receiveSnapshot(snap);
  await render(<ChatPanel snapshot={snap} />);
  return fake;
}

const toastText = () => useToasts.getState().current?.text;

afterEach(() => {
  useRoom.getState().leave();
  useToasts.setState({ current: null });
  resetStores();
});

describe('ChatPanel (BJ-222)', () => {
  it('under 13: no free text from others and no text field, quick phrases only (BJ-399)', async () => {
    await show('free', {}, false);
    await act(async () => {
      say(OTHER, { text: 'hemlig fritext' }, 1);
    });
    expect(screen.queryByText('hemlig fritext', { exact: false })).toBeNull();
    expect(screen.queryByLabelText('Skriv ett meddelande')).toBeNull();
    expect(screen.getByRole('button', { name: 'Snabbfraser' })).toBeOnTheScreen();
  });

  it('shows messages, hides muted/blocked users and sends quick phrases', async () => {
    const fake = await show();
    expect(screen.getByText('Inga meddelanden än.')).toBeOnTheScreen();
    await act(async () => {
      say(OTHER, { phraseId: 'snyggt' });
      say(BLOCKED, { text: 'spam' }, 1);
      say(ME, { text: 'hej' }, 2);
      say(OTHER, { phraseId: 'finns-inte' }, 3);
    });
    expect(screen.getByText('Saga#2: Snyggt!')).toBeOnTheScreen();
    expect(screen.getByText('Saga: hej')).toBeOnTheScreen();
    expect(screen.getByText('Saga#2: …')).toBeOnTheScreen();
    expect(screen.queryByText(/spam/)).toBeNull();
    expect(screen.queryByLabelText('Skriv ett meddelande')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Snabbfraser' }));
    const picker = within(screen.getByTestId('phrase-picker'));
    await fireEvent.press(picker.getByRole('button', { name: 'En runda till?' }));
    expect(fake.rpc).toHaveBeenCalledWith('send_chat', {
      p: { roomId: ROOM_ID, phraseId: 'en-runda-till' },
    });
  });

  it('shows English phrases and a former player for unknown senders', async () => {
    useSettings.setState({ language: 'en' });
    await show();
    await act(async () => say(BLOCKED.replace('1', '9'), { phraseId: 'snyggt' }));
    expect(screen.getByText('Former player: Nice one!')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Quick phrases' }));
    expect(screen.getByRole('button', { name: 'One more round?' })).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByTestId('phrase-picker-scrim', { includeHiddenElements: true }),
    );
    expect(screen.queryByRole('button', { name: 'One more round?' })).toBeNull();
  });

  it('free text: 120-char counter, send, clear; rate limits are explained', async () => {
    let fail: string | null = null;
    const fake = await show('free', {
      send_chat: () => {
        if (fail) throw rpcFailure(fail);
        return { ok: true };
      },
    });
    const input = screen.getByLabelText('Skriv ett meddelande');
    expect(input.props.maxLength).toBe(120);
    await fireEvent.press(screen.getByRole('button', { name: 'Skicka' }));
    expect(fake.rpc).not.toHaveBeenCalledWith('send_chat', expect.anything());
    await fireEvent.changeText(input, ' Bra spelat ');
    expect(screen.getByText('12/120')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Skicka' }));
    expect(fake.rpc).toHaveBeenCalledWith('send_chat', {
      p: { roomId: ROOM_ID, text: 'Bra spelat' },
    });
    expect(input.props.value).toBe('');

    for (const [code, copy] of [
      ['rate_limited', 'Lugn i stormen! Vänta en stund och försök igen.'],
      ['chat_muted', 'Din chatt är pausad just nu.'],
      ['chat_off', 'Chatten är avstängd.'],
      ['phrases_only', 'Bara snabbfraser i det här rummet.'],
    ] as const) {
      fail = code;
      await fireEvent.changeText(input, 'igen');
      await fireEvent(input, 'submitEditing');
      expect(toastText()).toBe(copy);
      expect(input.props.value).toBe('igen');
    }
  });

  it('shows only a note when the room has chat off', async () => {
    await show('off');
    expect(screen.getByText('Chatten är avstängd.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Snabbfraser' })).toBeNull();
  });

  it('long press → the report dialog with "Chattmeddelande" and the chat as snapshot, or mute (BJ-231)', async () => {
    let fail = false;
    const fake = await show('free', {
      report_player: () => {
        if (fail) throw rpcFailure('rate_limited');
        return { ok: true };
      },
      set_block: () => {
        if (fail) throw rpcFailure('network');
        return { ok: true };
      },
    });
    await act(async () => {
      say(OTHER, { text: 'elak text' });
      say(ME, { text: 'mitt' }, 1);
    });
    expect(screen.getByLabelText('Saga: mitt')).toBeDisabled();
    const line = () => screen.getByRole('button', { name: 'Saga#2: elak text' });
    expect(line().props.accessibilityHint).toBe('Håll inne för att rapportera eller tysta');

    await act(async () => say(OTHER, { text: 'ännu elakare' }, 2));
    await fireEvent(line(), 'longPress');
    await fireEvent.press(screen.getByRole('button', { name: 'Rapportera' }));
    const sheet = within(screen.getByTestId('report-sheet'));
    expect(sheet.getByText('Rapportera Saga#2')).toBeOnTheScreen();
    expect(sheet.getByRole('radio', { name: 'Chattmeddelande' })).toBeChecked();
    await fireEvent.press(sheet.getByRole('button', { name: 'Skicka' }));
    expect(fake.rpc).toHaveBeenCalledWith('report_player', {
      p: {
        targetId: OTHER,
        roomId: ROOM_ID,
        reason: 'chat',
        snapshot: 'nickname: Saga#2\nchat: elak text | ännu elakare',
      },
    });
    expect(toastText()).toBe('Tack! Vi tittar på det.');
    expect(screen.queryByTestId('report-sheet')).toBeNull();

    fail = true;
    await fireEvent(line(), 'longPress');
    await fireEvent.press(screen.getByRole('button', { name: 'Rapportera' }));
    await fireEvent.press(
      within(screen.getByTestId('report-sheet')).getByRole('button', { name: 'Skicka' }),
    );
    expect(toastText()).toBe('Du har skickat många rapporter idag. Försök igen i morgon.');
    await fireEvent.press(
      screen.getByTestId('report-sheet-scrim', { includeHiddenElements: true }),
    );

    await fireEvent(line(), 'longPress');
    await fireEvent.press(screen.getByTestId('dialog-scrim', { includeHiddenElements: true }));
    await fireEvent(line(), 'longPress');
    await fireEvent.press(screen.getByRole('button', { name: 'Tysta' }));
    expect(fake.rpc).toHaveBeenCalledWith('set_block', { p: { userId: OTHER, kind: 'mute' } });
    expect(screen.queryByText(/elak text/)).toBeNull();
    expect(toastText()).toBe('Något gick fel. Försök igen.');
  });

  it('mute succeeds with a confirmation, and a failing block list is ignored', async () => {
    await show('phrases', {
      list_blocks: () => {
        throw rpcFailure('network');
      },
      set_block: () => ({ ok: true }),
    });
    await act(async () => say(OTHER, { phraseId: 'snyggt' }));
    await fireEvent(screen.getByRole('button', { name: 'Saga#2: Snyggt!' }), 'longPress');
    await fireEvent.press(screen.getByRole('button', { name: 'Tysta' }));
    expect(toastText()).toBe('Saga#2 är tystad.');
  });

  it('ignores a block list that arrives after unmount', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    fakeSupabase({ list_blocks: () => new Promise((r) => (resolve = r)) });
    const view = await render(<ChatPanel snapshot={lobby()} />);
    await view.unmount();
    await act(async () => resolve({ blocks: [] }));
  });
});

describe('ReactionBar (BJ-222)', () => {
  it('sends a reaction and shows the latest ones', async () => {
    let fail = false;
    const fake = fakeSupabase({
      send_reaction: () => {
        if (fail) throw rpcFailure('rate_limited');
        return { ok: true };
      },
    });
    const snap = lobby();
    useRoom.getState().receiveSnapshot(snap);
    await render(<ReactionBar roomId={ROOM_ID} />);
    expect(screen.getAllByRole('button')).toHaveLength(8);
    await fireEvent.press(screen.getByRole('button', { name: 'Applåd' }));
    expect(fake.rpc).toHaveBeenCalledWith('send_reaction', { p: { roomId: ROOM_ID, emoji: '👏' } });
    const v = snap.room.stateVersion;
    await act(async () => {
      useRoom.getState().receiveEvent(roomEvent('reaction', v, { userId: OTHER, emoji: '🔥' }));
      useRoom.getState().receiveEvent(roomEvent('reaction', v, { userId: BLOCKED, emoji: '🎉' }));
    });
    expect(screen.getByText('🔥 Saga#2  🎉 Tidigare spelare')).toBeOnTheScreen();
    fail = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Apa som blundar' }));
    expect(toastText()).toBe('Lugn i stormen! Vänta en stund och försök igen.');
  });

  it('works without a room in the store', async () => {
    await render(<ReactionBar roomId={ROOM_ID} />);
    expect(screen.getByRole('button', { name: 'Eld' })).toBeOnTheScreen();
  });
});
