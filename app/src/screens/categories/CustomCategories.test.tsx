import { DEFAULT_CATEGORIES, type Category } from '@bokstavsjakt/game-core';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { analytics } from '@/analytics';
import { useEntitlements } from '@/stores/entitlements';
import { useRoomDraft } from '@/stores/roomDraft';

import { PROFANE } from '../../../test/profanity';
import { resetStores } from '../../../test/utils';
import { CategoryPickerScreen } from './CategoryPickerScreen';

const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });
const NOTE = 'Du har 3 egna kategorier. Med Pro: obegränsat antal egna kategorier.';

let onDone: jest.Mock;

async function openCustomTab(opts: { pro?: boolean; categories?: Category[] } = {}) {
  useEntitlements.setState({ pro: opts.pro ?? false, packs: [], allPacks: false, loaded: true });
  if (opts.categories) useRoomDraft.getState().update({ categories: opts.categories });
  onDone = jest.fn();
  await render(
    <CategoryPickerScreen
      onDone={onDone}
      onBack={jest.fn()}
      now={() => new Date('2026-05-04T12:00:00Z')}
    />,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Egna' }));
}

const field = () => screen.getByTestId('custom-field');
const addButton = () => screen.getByRole('button', { name: 'Lägg till' });
async function addCustom(name: string) {
  await fireEvent.changeText(field(), name);
  await fireEvent.press(addButton());
}
const chipNames = () =>
  within(screen.getByTestId('selected-chips'))
    .getAllByRole('button')
    .map((c) => String(c.props.accessibilityLabel).split(',')[0]);

afterEach(() => {
  resetStores();
  useRoomDraft.getState().reset();
  useEntitlements.setState({ pro: false, packs: [], allPacks: false, loaded: false });
  jest.restoreAllMocks();
});

describe('Custom categories in the picker (BJ-202)', () => {
  it('adds a custom category for a free host and saves it with Klar', async () => {
    await openCustomTab();
    expect(screen.getByText('0 av 3 egna kategorier')).toBeOnTheScreen();
    expect(screen.getByText(/Inga egna kategorier än/)).toBeOnTheScreen();
    expect(addButton()).toBeDisabled();
    await addCustom('  Saker i en   ryggsäck ');
    expect(screen.getByText('1 av 3 egna kategorier')).toBeOnTheScreen();
    expect(field().props.value).toBe('');
    expect(chipNames().at(-1)).toBe('Saker i en ryggsäck');
    expect(screen.getByRole('link', { name: 'Ta bort Saker i en ryggsäck' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Klar (9)' }));
    expect(useRoomDraft.getState().settings.categories.at(-1)).toEqual(
      custom('Saker i en ryggsäck'),
    );
    expect(onDone).toHaveBeenCalled();
  });

  it('adds with the keyboard submit too', async () => {
    await openCustomTab();
    await fireEvent.changeText(field(), 'Något i skogen');
    await fireEvent(field(), 'submitEditing');
    expect(chipNames().at(-1)).toBe('Något i skogen');
  });

  it('locks the field at 3 with the gentle note, the store link and limit_hit', async () => {
    const track = jest.spyOn(analytics, 'track');
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await openCustomTab();
    await addCustom('Ett ord');
    await addCustom('Två ord');
    expect(screen.queryByText(NOTE)).toBeNull();
    await addCustom('Tre ord');
    expect(screen.getByText('3 av 3 egna kategorier')).toBeOnTheScreen();
    expect(screen.getByText(NOTE)).toBeOnTheScreen();
    expect(field().props.editable).toBe(false);
    expect(addButton()).toBeDisabled();
    expect(track).toHaveBeenCalledWith('limit_hit', { limit: 'custom_categories' });
    await fireEvent.press(screen.getByRole('link', { name: 'Läs mer' }));
    expect(push).toHaveBeenCalledWith({ pathname: '/store', params: { from: 'limit' } });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('frees a slot when a custom category is removed', async () => {
    await openCustomTab({
      categories: [...DEFAULT_CATEGORIES, custom('A1'), custom('B2'), custom('C3')],
    });
    expect(field().props.editable).toBe(false);
    await fireEvent.press(screen.getByRole('link', { name: 'Ta bort B2' }));
    expect(screen.getByText('2 av 3 egna kategorier')).toBeOnTheScreen();
    expect(field().props.editable).toBe(true);
    expect(chipNames()).not.toContain('B2');
  });

  it('gives Pro unlimited custom categories within 15, with no note', async () => {
    await openCustomTab({ pro: true, categories: DEFAULT_CATEGORIES.slice(0, 3) });
    for (const name of ['Ett ord', 'Två ord', 'Tre ord', 'Fyra ord']) await addCustom(name);
    expect(screen.getByText('4 egna kategorier')).toBeOnTheScreen();
    expect(screen.queryByText(/Med Pro/)).toBeNull();
    expect(chipNames()).toHaveLength(7);
  });

  it('stops at 15 categories in total', async () => {
    const fourteen = [
      ...DEFAULT_CATEGORIES,
      ...Array.from({ length: 6 }, (_, i) => custom(`Egen ${i + 1}`)),
    ];
    await openCustomTab({ pro: true, categories: fourteen });
    expect(field().props.editable).toBe(true);
    await addCustom('Femton');
    expect(field().props.editable).toBe(false);
    expect(screen.getAllByText('Max 15 kategorier.').length).toBeGreaterThan(0);
  });

  it('explains every rejected name inline', async () => {
    await openCustomTab();
    await addCustom('A');
    expect(screen.getByTestId('custom-error')).toHaveTextContent(
      '⚠ Namnet behöver vara 2–30 tecken.',
    );
    await fireEvent.changeText(field(), 'Ab');
    expect(screen.queryByTestId('custom-error')).toBeNull();
    await addCustom('STAD');
    expect(screen.getByTestId('custom-error')).toHaveTextContent('⚠ Den kategorin finns redan.');
    await addCustom(`Mest ${PROFANE}`);
    expect(screen.getByTestId('custom-error')).toHaveTextContent(
      '⚠ Det ordet går inte att använda. Välj ett annat.',
    );
    await addCustom('Melloartist');
    expect(screen.getByTestId('custom-error')).toHaveTextContent(
      '⚠ ”Melloartist” finns i ett kategoripaket.',
    );
    expect(screen.queryByRole('link', { name: /från biblioteket/ })).toBeNull();
    expect(chipNames()).toHaveLength(8);
  });

  it('offers the library category instead of a custom copy (OQ-43)', async () => {
    await openCustomTab();
    await addCustom('sak man säger till en katt');
    expect(screen.getByTestId('custom-error')).toHaveTextContent(
      '⚠ ”Sak man säger till en katt” finns redan i biblioteket, med Känt ord.',
    );
    await fireEvent.press(
      screen.getByRole('link', { name: 'Välj ”Sak man säger till en katt” från biblioteket' }),
    );
    expect(chipNames().at(-1)).toBe('Sak man säger till en katt');
    expect(screen.getByText('0 av 3 egna kategorier')).toBeOnTheScreen();
    expect(screen.queryByTestId('custom-error')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Klar (9)' }));
    expect(useRoomDraft.getState().settings.categories.at(-1)).toMatchObject({
      id: 'kluriga.katt',
      custom: false,
    });
  });

  it('notes when a free host has more than 3 (e.g. after a refund)', async () => {
    await openCustomTab({
      categories: [
        ...DEFAULT_CATEGORIES.slice(0, 3),
        custom('A1'),
        custom('B2'),
        custom('C3'),
        custom('D4'),
      ],
    });
    expect(screen.getByText('4 av 3 egna kategorier')).toBeOnTheScreen();
    expect(
      screen.getByText('Utan Pro får rummet ha 3 egna kategorier. Ta bort 1 innan du sparar.'),
    ).toBeOnTheScreen();
  });

  it('carries a search without hits over to the custom field', async () => {
    useEntitlements.setState({ pro: false, packs: [], allPacks: false, loaded: true });
    await render(<CategoryPickerScreen onDone={jest.fn()} onBack={jest.fn()} />);
    await fireEvent.changeText(screen.getByTestId('category-search'), ' Saker på en strand ');
    await fireEvent.press(screen.getByRole('button', { name: 'Lägg till som egen' }));
    expect(field().props.value).toBe('Saker på en strand');
    await fireEvent.press(addButton());
    expect(chipNames().at(-1)).toBe('Saker på en strand');
  });
});
