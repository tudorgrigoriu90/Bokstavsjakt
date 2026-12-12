import { fireEvent, render, screen } from '@testing-library/react-native';

import { useToasts } from '@/components/Toast';
import { useDailyStatus } from '@/stores/dailyStatus';

import { fakeSupabase, resetStores, testProfile } from '../../../test/utils';
import { DeleteDataDialog } from './DeleteDataDialog';

afterEach(() => {
  resetStores();
  useToasts.setState({ current: null });
});

function renderDialog() {
  const onDismiss = jest.fn();
  const onDeleted = jest.fn();
  const done = render(<DeleteDataDialog visible onDismiss={onDismiss} onDeleted={onDeleted} />);
  return { onDismiss, onDeleted, done };
}

describe('DeleteDataDialog', () => {
  it('explains what goes and deletes on "Radera allt"', async () => {
    const { rpc } = fakeSupabase({
      delete_my_data: () => ({ ok: true }),
      ensure_profile: () => testProfile(),
    });
    const { onDeleted, done } = renderDialog();
    await done;
    expect(screen.getByText('Radera all din data?')).toBeOnTheScreen();
    expect(screen.getByText(/Köp finns kvar i butiken/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Radera allt' }));
    await screen.findByRole('button', { name: 'Radera allt' });
    expect(rpc).toHaveBeenCalledWith('delete_my_data', { p: {} });
    expect(onDeleted).toHaveBeenCalled();
  });

  it('offline: shows the network error and keeps the data', async () => {
    fakeSupabase({
      delete_my_data: () => {
        throw new Error('Network request failed');
      },
    });
    useDailyStatus.setState({
      byLang: { sv: { lastPlayedDate: null, streak: 3 }, ro: { lastPlayedDate: null, streak: 0 } },
    });
    const { onDeleted, done } = renderDialog();
    await done;
    await fireEvent.press(screen.getByRole('button', { name: 'Radera allt' }));
    await screen.findByRole('button', { name: 'Radera allt' });
    expect(useToasts.getState().current).toMatchObject({ tone: 'error' });
    expect(onDeleted).not.toHaveBeenCalled();
    expect(useDailyStatus.getState().byLang.sv?.streak).toBe(3);
  });

  it('can be cancelled', async () => {
    const { onDismiss, done } = renderDialog();
    await done;
    await fireEvent.press(screen.getByRole('button', { name: 'Avbryt' }));
    expect(onDismiss).toHaveBeenCalled();
  });
});
