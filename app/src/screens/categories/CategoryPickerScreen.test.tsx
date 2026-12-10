import { DEFAULT_CATEGORIES, type Category } from '@bokstavsjakt/game-core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { useEntitlements } from '@/stores/entitlements';
import { useRoomDraft } from '@/stores/roomDraft';
import { useSettings } from '@/stores/settings';
import { useAppVersion } from '@/version/appVersion';

import { fakeSupabase, resetStores } from '../../../test/utils';
import { CategoryPickerScreen } from './CategoryPickerScreen';

const DECEMBER = () => new Date('2026-12-04T12:00:00Z');
const MAY = () => new Date('2026-05-04T12:00:00Z');
const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });

let onDone: jest.Mock;
let onBack: jest.Mock;

async function open(
  opts: {
    pro?: boolean;
    packs?: string[];
    allPacks?: boolean;
    club?: boolean;
    categories?: Category[];
    now?: () => Date;
  } = {},
) {
  useEntitlements.setState({
    pro: opts.pro ?? false,
    packs: opts.packs ?? [],
    allPacks: opts.allPacks ?? false,
    club: opts.club ?? false,
    clubExpiresAt: opts.club ? '2027-01-10T00:00:00.000Z' : null,
    loaded: true,
  });
  if (opts.categories) useRoomDraft.getState().update({ categories: opts.categories });
  onDone = jest.fn();
  onBack = jest.fn();
  let n = 0;
  await render(
    <CategoryPickerScreen
      onDone={onDone}
      onBack={onBack}
      rng={() => (((n++ * 0.37) % 1) + 1) % 1}
      now={opts.now ?? DECEMBER}
    />,
  );
}

const box = (name: string) => screen.getByRole('checkbox', { name });
const chips = () =>
  within(screen.getByTestId('selected-chips'))
    .getAllByRole('button')
    .map((c) => String(c.props.accessibilityLabel).split(',')[0]);
const doneButton = () => screen.getByRole('button', { name: /^Klar \(/ });

afterEach(() => {
  resetStores();
  useRoomDraft.getState().reset();
  useEntitlements.setState({ pro: false, packs: [], allPacks: false, loaded: false });
  jest.restoreAllMocks();
});

describe('Category picker (BJ-201)', () => {
  it('starts from the draft: 8 classics selected, counter and Klar', async () => {
    await open();
    expect(screen.getByText('8/15')).toBeOnTheScreen();
    expect(screen.getByLabelText('8 av 15 kategorier valda')).toBeOnTheScreen();
    expect(box('Stad')).toBeChecked();
    expect(box('Färg')).not.toBeChecked();
    expect(chips()).toEqual(DEFAULT_CATEGORIES.map((c) => c.name));
    expect(doneButton()).toBeEnabled();
  });

  it('toggles library rows and writes the draft only on Klar', async () => {
    await open();
    await fireEvent.press(box('Färg'));
    expect(box('Färg')).toBeChecked();
    await fireEvent.press(box('Stad'));
    expect(screen.getByText('8/15')).toBeOnTheScreen();
    expect(useRoomDraft.getState().settings.categories).toHaveLength(8);
    expect(useRoomDraft.getState().settings.categories[0]?.name).toBe('Stad');
    await fireEvent.press(doneButton());
    expect(onDone).toHaveBeenCalled();
    const names = useRoomDraft.getState().settings.categories.map((c) => c.name);
    expect(names).not.toContain('Stad');
    expect(names.at(-1)).toBe('Färg');
    expect(useRoomDraft.getState().settings.categories.at(-1)).toEqual({
      id: 'klassiker.farg',
      name: 'Färg',
      custom: false,
      dict: 'farg',
    });
  });

  it('discards changes on back', async () => {
    await open();
    await fireEvent.press(box('Stad'));
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
    expect(useRoomDraft.getState().settings.categories).toHaveLength(8);
  });

  it('needs at least 3: Klar is disabled with the reason', async () => {
    await open({ categories: DEFAULT_CATEGORIES.slice(0, 3) });
    expect(screen.queryByText('Välj minst 3 kategorier.')).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Stad, vald. Dubbeltryck för att ta bort' }),
    );
    expect(screen.getByText('2/15')).toBeOnTheScreen();
    expect(screen.getByText('Välj minst 3 kategorier.')).toBeOnTheScreen();
    expect(doneButton()).toBeDisabled();
    expect(doneButton().props.accessibilityHint).toBe('Välj minst 3 kategorier.');
  });

  it('allows at most 15: unchecked rows are disabled', async () => {
    const fifteen = [
      ...DEFAULT_CATEGORIES,
      ...Array.from({ length: 7 }, (_, i) => custom(`Egen kategori ${i + 1}`)),
    ];
    await open({ categories: fifteen });
    expect(screen.getByText('15/15')).toBeOnTheScreen();
    expect(screen.getByText('Max 15 kategorier.')).toBeOnTheScreen();
    expect(box('Färg')).toBeDisabled();
    expect(box('Stad')).toBeEnabled();
    await fireEvent.press(box('Färg'));
    expect(screen.getByText('15/15')).toBeOnTheScreen();
    await fireEvent.press(box('Stad'));
    expect(box('Färg')).toBeEnabled();
  });

  it('searches with å/ä/ö kept distinct and offers to add a missing one as custom', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('category-search'), 'fågel');
    expect(box('Fågel')).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox', { name: 'Stad' })).toBeNull();
    await fireEvent.changeText(screen.getByTestId('category-search'), 'Saker i en ryggsäck');
    expect(screen.getByText('Ingen kategori matchar ”Saker i en ryggsäck”.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Lägg till som egen' }));
    expect(screen.getByRole('radio', { name: 'Egna' })).toBeChecked();
  });

  it('filters by theme chips', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Natur' }));
    expect(screen.getByRole('radio', { name: 'Natur' })).toBeChecked();
    expect(box('Fågel')).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox', { name: 'Stad' })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Alla' }));
    expect(box('Stad')).toBeOnTheScreen();
  });

  it('Slumpa replaces library picks from Klassiker + Sverige and keeps custom ones', async () => {
    await open({ categories: [...DEFAULT_CATEGORIES.slice(0, 4), custom('Saker i en ryggsäck')] });
    await fireEvent.press(screen.getByRole('button', { name: 'Slumpa' }));
    const draftless = chips();
    expect(draftless).toHaveLength(5);
    expect(draftless.at(-1)).toBe('Saker i en ryggsäck');
    expect(draftless.slice(0, 4)).not.toEqual(DEFAULT_CATEGORIES.slice(0, 4).map((c) => c.name));
  });

  it('reorders with accessibility actions and the long-press sheet', async () => {
    await open({ categories: DEFAULT_CATEGORIES.slice(0, 3) });
    const first = screen.getByRole('button', { name: 'Stad, vald. Dubbeltryck för att ta bort' });
    expect(first.props.accessibilityActions).toEqual([{ name: 'moveDown', label: 'Flytta ner' }]);
    await fireEvent(first, 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
    expect(chips()).toEqual(['Land', 'Stad', 'Flod eller sjö']);
    const middle = screen.getByRole('button', { name: 'Stad, vald. Dubbeltryck för att ta bort' });
    await fireEvent(middle, 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
    expect(chips()).toEqual(['Stad', 'Land', 'Flod eller sjö']);

    await fireEvent(screen.getByRole('button', { name: /^Land, vald/ }), 'longPress');
    const sheet = screen.getByTestId('move-sheet');
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Flytta ner' }));
    expect(chips()).toEqual(['Stad', 'Flod eller sjö', 'Land']);
    await fireEvent(screen.getByRole('button', { name: /^Land, vald/ }), 'longPress');
    expect(
      within(screen.getByTestId('move-sheet')).getByRole('button', { name: 'Flytta ner' }),
    ).toBeDisabled();
    await fireEvent.press(
      within(screen.getByTestId('move-sheet')).getByRole('button', { name: 'Flytta upp' }),
    );
    expect(chips()).toEqual(['Stad', 'Land', 'Flod eller sjö']);
    await fireEvent(screen.getByRole('button', { name: /^Stad, vald/ }), 'longPress');
    await fireEvent.press(
      within(screen.getByTestId('move-sheet')).getByRole('button', { name: 'Ta bort' }),
    );
    expect(chips()).toEqual(['Land', 'Flod eller sjö']);
    await fireEvent(screen.getByRole('button', { name: /^Land, vald/ }), 'longPress');
    expect(screen.getByTestId('move-sheet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('move-sheet-scrim', { includeHiddenElements: true }));
    expect(screen.queryByTestId('move-sheet')).toBeNull();
    expect(chips()).toEqual(['Land', 'Flod eller sjö']);
  });

  it('shows packs locked with the pack note and a store link', async () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    expect(screen.queryByRole('checkbox', { name: 'Melloartist' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Melodifestivalen, låst. Visa mer' }));
    const sheet = screen.getByTestId('locked-sheet');
    expect(within(sheet).getByText(/Melloartist/)).toBeOnTheScreen();
    expect(
      within(sheet).getByText('Den här kategorin ingår i ett kategoripaket.'),
    ).toBeOnTheScreen();
    await fireEvent.press(within(sheet).getByRole('link', { name: 'Läs mer' }));
    expect(push).toHaveBeenCalledWith({ pathname: '/store', params: { from: 'limit' } });
    expect(screen.queryByTestId('locked-sheet')).toBeNull();
  });

  it('hides the Club drop from non-members while the club flag is off (BJ-367)', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    await fireEvent.changeText(screen.getByTestId('category-search'), 'Mysplagg');
    expect(screen.queryByRole('button', { name: 'Vintermys, låst. Visa mer' })).toBeNull();
    expect(screen.queryByText('Vintermys')).toBeNull();
    expect(screen.queryByText('Kubi Club')).toBeNull();
  });

  it('still flags a selected Club category the host does not own while the flag is off', async () => {
    const drop: Category = {
      id: 'club_2026_12.varm-dryck',
      name: 'Varm dryck',
      custom: false,
      dict: null,
    };
    await open({ categories: [...DEFAULT_CATEGORIES, drop] });
    expect(screen.getByText('Låst för dig just nu: Varm dryck.')).toBeOnTheScreen();
  });

  it('previews the monthly Club drop for non-members once the club flag is on (BJ-341)', async () => {
    useAppVersion.setState({ flags: { club: true } });
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    await fireEvent.changeText(screen.getByTestId('category-search'), 'Mysplagg');
    expect(screen.queryByRole('checkbox', { name: 'Mysplagg' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Vintermys, låst. Visa mer' }));
    const sheet = screen.getByTestId('locked-sheet');
    expect(within(sheet).getByText('Mysplagg')).toBeOnTheScreen();
    expect(
      within(sheet).getByText('Ingår i Kubi Club: ett nytt kategoripaket den 1:a varje månad.'),
    ).toBeOnTheScreen();
    expect(within(sheet).queryByRole('link', { name: 'Läs mer' })).toBeNull();
  });

  it('lets a Club member pick the drop', async () => {
    await open({ club: true, packs: ['club_2026_12'] });
    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    await fireEvent.changeText(screen.getByTestId('category-search'), 'Varm dryck');
    expect(screen.getByRole('header', { name: 'Vintermys, ägs' })).toBeOnTheScreen();
    await fireEvent.press(box('Varm dryck'));
    await fireEvent.press(doneButton());
    expect(useRoomDraft.getState().settings.categories.at(-1)?.id).toBe('club_2026_12.varm-dryck');
  });

  it('lets an owner pick pack categories', async () => {
    await open({ packs: ['melodifestivalen'] });
    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    await fireEvent.press(box('Melloartist'));
    await fireEvent.press(doneButton());
    expect(useRoomDraft.getState().settings.categories.at(-1)?.id).toBe('melodifestivalen.artist');
  });

  it('marks owned packs "Ägs" and the others "Paket"; Pro alone unlocks none (BJ-205)', async () => {
    await open({ pro: true, packs: ['film_och_tv'] });
    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    expect(screen.getByRole('header', { name: 'Film & TV, ägs' })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Melodifestivalen, låst. Visa mer' }),
    ).toBeOnTheScreen();
  });

  it('opens every pack with Alla paket (BJ-205)', async () => {
    await open({ allPacks: true });
    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    expect(screen.queryByRole('button', { name: /låst\. Visa mer$/ })).toBeNull();
    expect(box('Melloartist')).toBeOnTheScreen();
  });

  it('flags selected pack categories the host does not own and removes them (BJ-205)', async () => {
    const mello: Category = {
      id: 'melodifestivalen.artist',
      name: 'Melloartist',
      custom: false,
      dict: 'svensk-artist',
    };
    await open({ categories: [...DEFAULT_CATEGORIES, mello] });
    expect(screen.getByText('Låst för dig just nu: Melloartist.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ta bort låsta' }));
    expect(screen.queryByText(/Låst för dig just nu/)).toBeNull();
    expect(chips()).not.toContain('Melloartist');
    await act(() => screen.unmount());

    // Not judged before get_entitlements has answered (the server decides anyway).
    useEntitlements.setState({ loaded: false });
    fakeSupabase({ get_entitlements: () => new Promise(() => undefined) });
    useRoomDraft.getState().update({ categories: [...DEFAULT_CATEGORIES, mello] });
    await render(<CategoryPickerScreen onDone={jest.fn()} onBack={jest.fn()} />);
    expect(screen.queryByText(/Låst för dig just nu/)).toBeNull();
  });

  it('opens seasonal sets in season and locks them outside it', async () => {
    await open({ now: DECEMBER });
    await fireEvent.press(screen.getByRole('radio', { name: 'Säsong' }));
    expect(box('Något som lyser i advent')).toBeOnTheScreen();
    await act(() => screen.unmount());

    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await open({ now: MAY });
    await fireEvent.press(screen.getByRole('radio', { name: 'Säsong' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Jul, låst. Visa mer' }));
    const sheet = screen.getByTestId('locked-sheet');
    expect(
      within(sheet).getByText('Gratis för alla 1/12–31/12 varje år, och alltid med Pro.'),
    ).toBeOnTheScreen();
    await fireEvent.press(within(sheet).getByRole('link', { name: 'Läs mer' }));
    expect(push).toHaveBeenCalledWith({ pathname: '/store', params: { from: 'limit' } });
  });

  it('in the browser game the locked sheets point to the app, never to the store (BJ-282)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await open({ now: MAY });
    await fireEvent.press(screen.getByRole('radio', { name: 'Säsong' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Jul, låst. Visa mer' }));
    const sheet = within(screen.getByTestId('locked-sheet'));
    expect(sheet.queryByRole('link', { name: 'Läs mer' })).toBeNull();
    expect(sheet.getByRole('link', { name: 'Ladda ner appen' })).toBeOnTheScreen();
    await fireEvent.press(sheet.getByRole('button', { name: 'Stäng' }));

    await fireEvent.press(screen.getByRole('radio', { name: 'Paket' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Melodifestivalen, låst. Visa mer' }));
    const pack = within(screen.getByTestId('locked-sheet'));
    expect(pack.getByText('Pro och kategoripaket finns i appen.')).toBeOnTheScreen();
    expect(pack.getByRole('link', { name: 'Ladda ner appen' })).toBeOnTheScreen();
    expect(push).not.toHaveBeenCalled();
  });

  it('closes the locked sheet without leaving', async () => {
    await open({ now: MAY });
    await fireEvent.press(screen.getByRole('radio', { name: 'Säsong' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Midsommar, låst. Visa mer' }));
    await fireEvent.press(
      within(screen.getByTestId('locked-sheet')).getByRole('button', { name: 'Stäng' }),
    );
    expect(screen.queryByTestId('locked-sheet')).toBeNull();
  });

  it('opens every season while the seasonalOverride flag is on (BJ-206)', async () => {
    useAppVersion.setState({ flags: { seasonalOverride: true } });
    await open({ now: MAY });
    await fireEvent.press(screen.getByRole('radio', { name: 'Säsong' }));
    expect(box('Blomma i kransen')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /låst\. Visa mer$/ })).toBeNull();
  });

  it('keeps seasonal sets open for Pro all year', async () => {
    await open({ now: MAY, pro: true });
    await fireEvent.press(screen.getByRole('radio', { name: 'Säsong' }));
    expect(box('Blomma i kransen')).toBeOnTheScreen();
  });

  it('mounts the saved sets in Sparade and loads one, asking first after edits (BJ-204)', async () => {
    const set = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Fredagsmys',
      categories: [custom('Godis'), custom('Film'), custom('Snacks')],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    fakeSupabase({ list_category_sets: () => ({ sets: [set] }) });
    await open({ pro: true });
    await fireEvent.press(screen.getByRole('radio', { name: 'Sparade' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Använd Fredagsmys' }));
    await fireEvent.press(doneButton());
    expect(useRoomDraft.getState().settings.categories.map((c) => c.name)).toEqual([
      'Godis',
      'Film',
      'Snacks',
    ]);

    await fireEvent.press(screen.getByRole('radio', { name: 'Bibliotek' }));
    await fireEvent.press(box('Stad'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Sparade' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Använd Fredagsmys' }));
    expect(screen.getByText('Ersätta dina nuvarande kategorier?')).toBeOnTheScreen();
  });

  it('shows the saved-sets Pro note to free hosts without sets', async () => {
    fakeSupabase({ list_category_sets: () => ({ sets: [] }) });
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Sparade' }));
    expect(await screen.findByText(/Spara egna listor med Pro\./)).toBeOnTheScreen();
  });

  it('reads entitlements when they are not loaded yet', async () => {
    const { rpc } = fakeSupabase({
      get_entitlements: () => ({
        pro: false,
        packs: ['film_och_tv'],
        allPacks: false,
        club: false,
        clubExpiresAt: null,
      }),
    });
    useEntitlements.setState({ loaded: false });
    await render(<CategoryPickerScreen onDone={jest.fn()} onBack={jest.fn()} />);
    expect(rpc).toHaveBeenCalledWith('get_entitlements', { p: {} });
    await act(() => Promise.resolve());
    expect(useEntitlements.getState().packs).toEqual(['film_och_tv']);
  });

  it("offers a Romanian room Romania's library and keeps only usable saved categories (BJ-358)", async () => {
    useSettings.setState({ gameLanguage: 'ro' });
    useRoomDraft.getState().reset();
    const set = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Mix',
      categories: [
        { id: 'klassiker.stad', name: 'Stad', custom: false, dict: 'stad' },
        { id: 'klassiker.oras', name: 'Oraș', custom: false, dict: 'stad' },
        custom('Ciorbe'),
        custom('Dulciuri'),
      ],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    fakeSupabase({ list_category_sets: () => ({ sets: [set] }) });
    await open({ pro: true });
    expect(useRoomDraft.getState().settings.language).toBe('ro');
    expect(chips()[0]).toBe('Stad');
    expect(useRoomDraft.getState().settings.categories[0]).toEqual({
      id: 'klassiker.oras',
      name: 'Oraș',
      custom: false,
      dict: 'stad',
    });
    // Romanian categories read in Swedish where the Swedish library has the same one.
    expect(box('Stad')).toBeOnTheScreen();
    // Romania has no packs, so there is no packs filter either.
    expect(screen.queryByRole('radio', { name: 'Paket' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Rumänien' })).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Sök kategori'), 'judet');
    expect(box('Romanian county')).toBeOnTheScreen();
    await fireEvent.press(box('Romanian county'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Sparade' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Använd Mix' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Ersätt' }));
    await fireEvent.press(doneButton());
    expect(useRoomDraft.getState().settings.categories.map((c) => c.name)).toEqual([
      'Oraș',
      'Ciorbe',
      'Dulciuri',
    ]);
  });
});
