/**
 * FR-124 / OQ-25: no sales pitch while playing. Renders the in-round screens of a room whose host
 * has no Pro, at the free limit, and asserts that no Pro, store or upsell text appears.
 */
import { render, screen } from '@testing-library/react-native';

import { sv } from '@/i18n/sv';
import { initRoom } from '@/realtime/roomReducer';
import { useAnswers } from '@/stores/answers';
import { useRoom } from '@/stores/room';

import { fakeSupabase, resetStores } from '../../../test/utils';
import { stateSnapshot } from '../../../test/room';
import { RoundScreen } from './RoundScreen';

const UPSELL_COPY = Object.values(sv.upsell);
const FORBIDDEN = /\bPro\b|Butik|Köp|Uppgradera|Läs mer/;

afterEach(() => {
  useRoom.getState().leave();
  useAnswers.getState().reset();
  resetStores();
});

describe('no upsell during play (FR-124)', () => {
  it.each([
    'LETTER_REVEAL',
    'ANSWERING',
    'COLLECTING',
    'VALIDATING',
    'ROUND_RESULTS',
    'GAME_OVER',
  ] as const)('%s shows no Pro or store text', async (state) => {
    fakeSupabase({ get_review: () => ({ categoryIndex: 0, groups: [] }) });
    const base = stateSnapshot(state);
    const snapshot = stateSnapshot(state, {
      room: { hostIsPro: false, settings: { ...base.room.settings, maxPlayers: 10 } },
      round: { reviewCategoryIndex: 0 },
    });
    await render(<RoundScreen data={initRoom(snapshot, Date.now())} />);
    expect(screen.queryAllByText(FORBIDDEN, { includeHiddenElements: true })).toHaveLength(0);
    for (const copy of UPSELL_COPY) {
      expect(screen.queryAllByText(copy, { includeHiddenElements: true })).toHaveLength(0);
    }
    expect(screen.queryAllByRole('link', { name: FORBIDDEN })).toHaveLength(0);
  });
});
