import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { useToasts } from '@/components/Toast';
import { resetEntitlementsForTests, useEntitlements } from '@/stores/entitlements';
import type { Category, CategorySet } from '@/api/categorySets';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { copyName, SavedSetsPanel, type SavedSetsPanelProps } from './SavedSetsPanel';

const cat = (name: string): Category => ({ id: null, name, custom: true, dict: null });
const CURRENT = [cat('Stad'), cat('Land'), cat('Djur')];
const ID1 = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const ID3 = '33333333-3333-4333-8333-333333333333';

function set(id: string, name: string, n = 3): CategorySet {
  return {
    id,
    name,
    categories: Array.from({ length: n }, (_, i) => cat(`Kat ${i + 1}`)),
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

let sets: CategorySet[];
let saved: unknown[];
let deleted: string[];

beforeEach(() => {
  sets = [set(ID1, 'Familjens favoriter', 8), set(ID2, 'Fredagsmys', 10)];
  saved = [];
  deleted = [];
  useEntitlements.setState({ pro: true, loaded: true });
  fakeSupabase({
    list_category_sets: () => ({ sets }),
    save_category_set: (p) => {
      saved.push(p);
      const req = p as { id?: string; name: string; categories: Category[] };
      const row: CategorySet = {
        id: req.id ?? ID3,
        name: req.name,
        categories: req.categories,
        updatedAt: '2026-12-02T10:00:00.000Z',
      };
      sets = [row, ...sets.filter((s) => s.id !== row.id)];
      return row;
    },
    delete_category_set: (p) => {
      const { id } = p as { id: string };
      deleted.push(id);
      sets = sets.filter((s) => s.id !== id);
      return { ok: true };
    },
  });
});
afterEach(() => {
  resetEntitlementsForTests();
  resetStores();
  useToasts.setState({ current: null });
});

function renderPanel(overrides: Partial<SavedSetsPanelProps> = {}) {
  const props: SavedSetsPanelProps = {
    current: CURRENT,
    hasUnsavedChanges: false,
    onUse: jest.fn(),
    ...overrides,
  };
  return { props, done: render(<SavedSetsPanel {...props} />) };
}

const toast = () => useToasts.getState().current;

describe('copyName', () => {
  it('prefixes "Kopia av" and stays within 30 characters', () => {
    expect(copyName('Fredagsmys', 'Kopia av {name}')).toBe('Kopia av Fredagsmys');
    expect(copyName('Familjens stora favoriter!', 'Kopia av {name}')).toHaveLength(30);
  });
});

describe('SavedSetsPanel', () => {
  it('lists name, category count, last edited and the 2/50 counter', async () => {
    await renderPanel().done;
    expect(await screen.findByText('Familjens favoriter')).toBeOnTheScreen();
    expect(screen.getByText('2/50')).toBeOnTheScreen();
    expect(screen.getAllByText(/8 kat\. · ändrad /)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Använd Fredagsmys' })).toBeOnTheScreen();
  });

  it('uses a set right away when nothing is unsaved', async () => {
    const { props, done } = renderPanel();
    await done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Använd Fredagsmys' }));
    expect(props.onUse).toHaveBeenCalledWith(sets[1]?.categories);
  });

  it('asks before replacing unsaved changes', async () => {
    const { props, done } = renderPanel({ hasUnsavedChanges: true });
    await done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Använd Fredagsmys' }));
    expect(props.onUse).not.toHaveBeenCalled();
    expect(screen.getByText('Ersätta dina nuvarande kategorier?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Avbryt' }));
    expect(props.onUse).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Använd Fredagsmys' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Ersätt' }));
    expect(props.onUse).toHaveBeenCalledTimes(1);
  });

  it('saves the current selection after a name prompt', async () => {
    await renderPanel().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Spara nuvarande som lista' }));
    const spara = screen.getByRole('button', { name: 'Spara' });
    expect(spara).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Namn på listan'), '  Kusinerna ');
    await fireEvent.press(screen.getByRole('button', { name: 'Spara' }));
    expect(saved).toEqual([{ name: 'Kusinerna', categories: CURRENT }]);
    expect(await screen.findByText('Kusinerna')).toBeOnTheScreen();
    expect(screen.getByText('3/50')).toBeOnTheScreen();
    expect(toast()).toMatchObject({ text: 'Listan är sparad.', tone: 'success' });
  });

  it.each([
    ['set_limit', 'Du har 50 set. Ta bort ett för att spara ett nytt.'],
    ['profanity', 'Det ordet går inte att använda. Välj ett annat.'],
    ['pro_required', 'Det här kräver Pro.'],
  ])('maps %s to friendly copy', async (code, text) => {
    fakeSupabase({
      list_category_sets: () => ({ sets }),
      save_category_set: () => {
        throw rpcFailure(code);
      },
    });
    await renderPanel().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Spara nuvarande som lista' }));
    await fireEvent.changeText(screen.getByLabelText('Namn på listan'), 'Ny');
    await fireEvent.press(screen.getByRole('button', { name: 'Spara' }));
    expect(await screen.findByText(new RegExp(text.replace(/[.?]/g, '\\$&')))).toBeOnTheScreen();
  });

  it('renames, replaces categories, duplicates and deletes through the actions sheet', async () => {
    await renderPanel().done;
    const more = async () =>
      fireEvent.press(await screen.findByRole('button', { name: 'Fler val för Fredagsmys' }));

    await more();
    await fireEvent.press(screen.getByRole('button', { name: 'Byt namn' }));
    const field = screen.getByLabelText('Namn på listan');
    expect(field.props.value).toBe('Fredagsmys');
    await fireEvent.changeText(field, 'Lördagsmys');
    await fireEvent.press(screen.getByRole('button', { name: 'Spara' }));
    expect(saved.at(-1)).toEqual({
      id: ID2,
      name: 'Lördagsmys',
      categories: set(ID2, 'x', 10).categories,
    });
    expect(await screen.findByText('Lördagsmys')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Fler val för Lördagsmys' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Ersätt med nuvarande val' }));
    expect(saved.at(-1)).toEqual({ id: ID2, name: 'Lördagsmys', categories: CURRENT });

    await fireEvent.press(await screen.findByRole('button', { name: 'Fler val för Lördagsmys' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Duplicera' }));
    expect(saved.at(-1)).toMatchObject({ name: 'Kopia av Lördagsmys' });
    expect(saved.at(-1)).not.toHaveProperty('id');

    await fireEvent.press(await screen.findByRole('button', { name: 'Fler val för Lördagsmys' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Ta bort' }));
    expect(screen.getByText('Ta bort ”Lördagsmys”?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ta bort listan' }));
    expect(deleted).toEqual([ID2]);
    await waitFor(() => expect(screen.queryByText('Lördagsmys')).toBeNull());
  });

  it('reports a failing delete', async () => {
    fakeSupabase({
      list_category_sets: () => ({ sets }),
      delete_category_set: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await renderPanel().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Fler val för Fredagsmys' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Ta bort' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Ta bort listan' }));
    expect(toast()?.tone).toBe('error');
    expect(screen.getByText('Fredagsmys')).toBeOnTheScreen();
  });

  it('closes sheets with the scrim', async () => {
    await renderPanel().done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Fler val för Fredagsmys' }));
    await fireEvent.press(screen.getByTestId('dialog-scrim', { includeHiddenElements: true }));
    expect(screen.queryByRole('button', { name: 'Byt namn' })).toBeNull();
  });

  it('shows the empty state for a Pro player without sets', async () => {
    sets = [];
    await renderPanel().done;
    expect(await screen.findByText('Inga sparade listor än. Spara din första!')).toBeOnTheScreen();
    expect(screen.getByText('0/50')).toBeOnTheScreen();
  });

  it('free players see the locked entry with the gentle Pro note, not a modal', async () => {
    useEntitlements.setState({ pro: false });
    sets = [];
    await renderPanel().done;
    expect(await screen.findByText('Spara egna listor med Pro.')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Läs mer' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Spara nuvarande som lista' })).toBeNull();
  });

  it('after a refund sets stay listed: Använd is disabled, delete still works', async () => {
    useEntitlements.setState({ pro: false });
    await renderPanel().done;
    expect(await screen.findByRole('button', { name: 'Använd Fredagsmys' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Fler val för Fredagsmys' }));
    expect(screen.queryByRole('button', { name: 'Byt namn' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ta bort' })).toBeOnTheScreen();
  });

  it('offline shows a retry state', async () => {
    let fail = true;
    fakeSupabase({
      list_category_sets: () => {
        if (fail) throw rpcFailure('rate_limited');
        return { sets };
      },
    });
    await renderPanel().done;
    expect(
      await screen.findByText('Lugn i stormen! Vänta en stund och försök igen.'),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Fredagsmys')).toBeOnTheScreen();
  });
});
