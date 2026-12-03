import { fireEvent, render, screen } from '@testing-library/react-native';

import { useToasts } from '@/components/Toast';
import { resetEntitlementsForTests, useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { ProBadgeToggle } from './ProBadgeToggle';

afterEach(() => {
  resetEntitlementsForTests();
  resetStores();
  useToasts.setState({ current: null });
});

const LABEL = 'Visa Pro-märke';

describe('ProBadgeToggle', () => {
  it('is hidden for players without Pro (no upsell here)', async () => {
    useSession.setState({ profile: testProfile() });
    await render(<ProBadgeToggle />);
    expect(screen.queryByRole('switch', { name: LABEL })).toBeNull();
  });

  it('lets a Pro player opt out of the badge via update_profile', async () => {
    useEntitlements.setState({ pro: true, loaded: true });
    useSession.setState({ profile: testProfile({ showProBadge: true }) });
    const calls: unknown[] = [];
    fakeSupabase({
      update_profile: (p) => {
        calls.push(p);
        return testProfile({ showProBadge: false });
      },
    });
    await render(<ProBadgeToggle />);
    const toggle = screen.getByRole('switch', { name: LABEL });
    expect(toggle).toBeChecked();
    await fireEvent(toggle, 'valueChange', false);
    expect(calls).toEqual([{ showProBadge: false }]);
    expect(useSession.getState().profile?.showProBadge).toBe(false);
    expect(screen.getByRole('switch', { name: LABEL })).not.toBeChecked();
    expect(screen.getByText('Märket syns för andra i lobbyn.')).toBeOnTheScreen();
  });

  it('rolls back and explains when saving fails', async () => {
    useEntitlements.setState({ pro: true, loaded: true });
    useSession.setState({ profile: testProfile({ showProBadge: false }) });
    fakeSupabase({
      update_profile: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await render(<ProBadgeToggle />);
    await fireEvent(screen.getByRole('switch', { name: LABEL }), 'valueChange', true);
    expect(useSession.getState().profile?.showProBadge).toBe(false);
    expect(useToasts.getState().current?.tone).toBe('error');
    expect(screen.getByRole('switch', { name: LABEL })).not.toBeChecked();
  });
});
