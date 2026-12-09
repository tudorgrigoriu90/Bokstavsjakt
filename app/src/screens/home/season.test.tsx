import { getSeasonalSet, type SeasonalSet } from '@bokstavsjakt/content';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useConnectivity } from '@/stores/connectivity';

import { resetStores } from '../../../test/utils';
import { seasonOrnament, SeasonCard } from './SeasonCard';

const set = (id: string): SeasonalSet => {
  const s = getSeasonalSet('sv', id);
  if (!s) throw new Error(`no seasonal set ${id}`);
  return s;
};

afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('seasonal skins (BJ-206 AC4)', () => {
  it('gives Midsommar a flower wreath, Jul a straw star and Mello no folk ornament', () => {
    expect(seasonOrnament(set('sasong_midsommar'))).toBe('wreath');
    expect(seasonOrnament(set('sasong_jul'))).toBe('straw-star');
    expect(seasonOrnament(set('sasong_mello'))).toBeNull();
    // A future folk-style set without its own motif falls back to the flower.
    expect(seasonOrnament({ ...set('sasong_jul'), id: 'sasong_paask' })).toBe('flower');
  });

  it('gives Crăciun the straw star and the other Romanian seasons the flower (BJ-357)', () => {
    const ro = (id: string) => getSeasonalSet('ro', id) as SeasonalSet;
    expect(seasonOrnament(ro('sezon_craciun'))).toBe('straw-star');
    expect(seasonOrnament(ro('sezon_martisor'))).toBe('flower');
    expect(seasonOrnament(ro('sezon_1decembrie'))).toBe('flower');
  });
});

describe('SeasonCard (BJ-206)', () => {
  it.each([
    ['2026-12-24T12:00:00Z', 'Jul', 'ornament-straw-star', '31/12'],
    ['2026-06-19T12:00:00Z', 'Midsommar', 'ornament-wreath', '30/6'],
    ['2026-02-28T12:00:00Z', 'Mello-säsong', null, '31/3'],
  ])('shows the set in season (%s) with its skin', async (at, name, ornament, to) => {
    await render(<SeasonCard now={new Date(at)} />);
    expect(screen.getByText(`Säsong: ${name}`)).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(`gratis för alla till ${to}`))).toBeOnTheScreen();
    const hidden = { includeHiddenElements: true };
    if (ornament) expect(screen.getByTestId(ornament, hidden)).toBeOnTheScreen();
    else expect(screen.queryByTestId(/^ornament-/, hidden)).toBeNull();
  });

  it('follows the Stockholm date: 31 Dec 23:30 local is still Jul, 1 Jan is not', async () => {
    await render(<SeasonCard now={new Date('2026-12-31T22:30:00Z')} />);
    expect(screen.getByText('Säsong: Jul')).toBeOnTheScreen();
    await render(<SeasonCard now={new Date('2026-12-31T23:00:00Z')} />);
    expect(screen.queryByText(/^Säsong:/)).toBeNull();
  });

  it('shows nothing outside every season', async () => {
    await render(<SeasonCard now={new Date('2026-05-04T12:00:00Z')} />);
    expect(screen.queryByTestId('season-card')).toBeNull();
  });

  it('opens room creation, but not offline', async () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await render(<SeasonCard now={new Date('2026-12-24T12:00:00Z')} />);
    await fireEvent.press(screen.getByRole('button', { name: /^Säsong: Jul\./ }));
    expect(push).toHaveBeenCalledWith('/room/create');

    await act(() => useConnectivity.setState({ online: false }));
    await render(<SeasonCard now={new Date('2026-12-24T12:00:00Z')} />);
    expect(screen.queryByRole('button', { name: /^Säsong: Jul\./ })).toBeNull();
  });
});
