import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useAnswers, type SubmitStatus } from '@/stores/answers';

import { resetStores } from '../../../test/utils';
import { ME, OTHER, stateSnapshot } from '../../../test/room';
import { StopOverlay } from './StopOverlay';

const NOW = Date.parse('2026-12-01T18:00:00.000Z');
const graceUntil = new Date(NOW + 3000).toISOString();

function collecting(stoppedBy: string | null) {
  return stateSnapshot('COLLECTING', { round: { stoppedBy, graceUntil } });
}

async function show(stoppedBy: string | null, status: SubmitStatus = 'idle') {
  useAnswers.setState({ status });
  await render(<StopOverlay snapshot={collecting(stoppedBy)} clockOffsetMs={0} />);
}

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => {
  jest.useRealTimers();
  useAnswers.getState().reset();
  resetStores();
});

describe('StopOverlay (BJ-176)', () => {
  it('names the player who pressed STOPP, counts the grace down and announces it', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await show(OTHER);
    expect(screen.getByText('Saga#2 tryckte STOPP!')).toBeOnTheScreen();
    expect(screen.getByText('Skriv klart – svaren skickas.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('STOPP! Saga#2 tryckte STOPP! 3 sekunder kvar.');
    const ring = () => screen.getByTestId('grace-ring', { includeHiddenElements: true });
    expect(ring()).toHaveTextContent('3');
    await act(async () => {
      jest.advanceTimersByTime(1200);
    });
    expect(ring()).toHaveTextContent('2');
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(ring()).toHaveTextContent('0');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Pro|Butik/)).toBeNull();
  });

  it('says "Du tryckte STOPP!" for me and "Tiden är ute!" on timeout', async () => {
    await show(ME);
    expect(screen.getByText('Du tryckte STOPP!')).toBeOnTheScreen();
    await show(null);
    expect(screen.getByText('Tiden är ute!')).toBeOnTheScreen();
  });

  it('falls back to STOPP! for a player who already left', async () => {
    await show('11111111-2222-4333-8444-555555555555');
    expect(screen.getAllByText('STOPP!').length).toBeGreaterThanOrEqual(1);
  });

  it('shows the delivery status of my answers', async () => {
    await show(OTHER, 'sending');
    expect(screen.getByTestId('sending')).toBeOnTheScreen();
    await act(async () => useAnswers.setState({ status: 'retrying' }));
    expect(screen.getByText('Svaren kom inte fram. Försöker igen…')).toBeOnTheScreen();
    await act(async () => useAnswers.setState({ status: 'sent' }));
    expect(screen.getByText('✓ Svaren är skickade')).toBeOnTheScreen();
    expect(screen.getByText('Väntar på alla…')).toBeOnTheScreen();
    expect(screen.queryByTestId('grace-ring', { includeHiddenElements: true })).toBeNull();
    await act(async () => useAnswers.setState({ status: 'too_late' }));
    expect(screen.getByText('Tiden tog slut innan svaren kom fram.')).toBeOnTheScreen();
    await act(async () => useAnswers.setState({ status: 'failed' }));
    expect(screen.getByText('Tiden tog slut innan svaren kom fram.')).toBeOnTheScreen();
  });

  it('copes without a round', async () => {
    await render(
      <StopOverlay snapshot={stateSnapshot('COLLECTING', { round: null })} clockOffsetMs={0} />,
    );
    expect(screen.getByText('Tiden är ute!')).toBeOnTheScreen();
  });
});
