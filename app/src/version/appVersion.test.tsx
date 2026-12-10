import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Text } from 'react-native';

import { callRpc, onRpcError } from '@/api/rpc';
import { useSession } from '@/stores/session';

import { fakeSupabase, resetStores, rpcFailure } from '../../test/utils';
import {
  checkAppVersion,
  resetAppVersionForTests,
  startAppVersionCheck,
  useAppVersion,
  useFeatureFlag,
} from './appVersion';
import { UpdateBanner } from './UpdateBanner';
import { VersionGate } from './VersionGate';

const CONFIG = {
  minVersion: '0.1.0',
  recommendedVersion: '0.2.0',
  flags: { daily: true },
  updateRequired: false,
  updateRecommended: true,
};

let asked: unknown[];
function serve(config: unknown) {
  asked = [];
  return fakeSupabase({
    get_app_config: (p) => {
      asked.push(p);
      return config;
    },
  });
}

beforeEach(() => {
  resetAppVersionForTests();
  serve(CONFIG);
});
afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('checkAppVersion (BJ-304)', () => {
  it('sends the app version and stores the answer', async () => {
    await checkAppVersion('0.1.5');
    expect(asked).toEqual([{ appVersion: '0.1.5' }]);
    expect(useAppVersion.getState()).toMatchObject({
      updateRequired: false,
      updateRecommended: true,
      flags: { daily: true },
    });
  });

  it('uses the version from app.json by default', async () => {
    await checkAppVersion();
    expect(asked).toEqual([{ appVersion: expect.stringMatching(/^\d+\.\d+\.\d+$/) }]);
  });

  it('fails open: a failed check blocks nothing (the server still answers update_required)', async () => {
    fakeSupabase({
      get_app_config: () => {
        throw new Error('Network request failed');
      },
    });
    await checkAppVersion('0.1.0');
    expect(useAppVersion.getState()).toMatchObject({
      updateRequired: false,
      updateRecommended: false,
    });
  });

  it('any RPC answering update_required blocks the app', async () => {
    fakeSupabase({
      get_daily: () => {
        throw rpcFailure('update_required');
      },
    });
    await expect(callRpc('get_daily', {})).rejects.toMatchObject({ code: 'update_required' });
    expect(useAppVersion.getState().updateRequired).toBe(true);
  });

  it('rpc error listeners can be removed', async () => {
    const seen: string[] = [];
    const off = onRpcError((code) => seen.push(code));
    fakeSupabase({
      get_daily: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await expect(callRpc('get_daily', {})).rejects.toBeDefined();
    off();
    await expect(callRpc('get_daily', {})).rejects.toBeDefined();
    expect(seen).toEqual(['rate_limited']);
  });

  it('checks at once when the session is already ready', async () => {
    useSession.setState({ status: 'ready' });
    const stop = startAppVersionCheck();
    await act(async () => undefined);
    expect(asked).toHaveLength(1);
    stop();
  });

  it('checks each time a session becomes ready', async () => {
    const stop = startAppVersionCheck();
    expect(asked).toHaveLength(0);
    await act(async () => useSession.setState({ status: 'ready' }));
    expect(asked).toHaveLength(1);
    await act(async () => useSession.setState({ status: 'ready', userId: 'x' }));
    expect(asked).toHaveLength(1);
    await act(async () => useSession.setState({ status: 'loading' }));
    await act(async () => useSession.setState({ status: 'ready' }));
    expect(asked).toHaveLength(2);
    stop();
  });
});

describe('useFeatureFlag (BJ-331)', () => {
  function Flags() {
    const pub = useFeatureFlag('publicRooms');
    const free = useFeatureFlag('freeTextChat');
    return <Text>{`${String(pub)} ${String(free)}`}</Text>;
  }

  it('uses the defaults until the server answers, then the server flags', async () => {
    await render(<Flags />);
    // Free-text chat is off by default at launch (BJ-371).
    expect(screen.getByText('false false')).toBeOnTheScreen();
    await act(async () =>
      useAppVersion.setState({ flags: { publicRooms: true, freeTextChat: true } }),
    );
    expect(screen.getByText('true true')).toBeOnTheScreen();
  });
});

describe('VersionGate', () => {
  it('shows the app normally', async () => {
    await render(
      <VersionGate>
        <Text>appen</Text>
      </VersionGate>,
    );
    expect(screen.getByText('appen')).toBeOnTheScreen();
  });

  it('below the minimum: a blocking update screen with the store link', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    useAppVersion.setState({ updateRequired: true });
    await render(
      <VersionGate>
        <Text>appen</Text>
      </VersionGate>,
    );
    expect(screen.queryByText('appen')).toBeNull();
    expect(screen.getByText('Dags att uppdatera')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Tillbaka' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Uppdatera i Google Play' }));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('play.google.com'));
  });
});

describe('UpdateBanner', () => {
  it('is hidden unless an update is recommended', async () => {
    await render(<UpdateBanner />);
    expect(screen.queryByText('En ny version finns.')).toBeNull();
  });

  it('opens the store and can be dismissed', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    useAppVersion.setState({ updateRecommended: true });
    await render(<UpdateBanner />);
    expect(screen.getByText('En ny version finns.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Uppdatera' }));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('play.google.com'));
    await fireEvent.press(screen.getByRole('button', { name: 'Stäng' }));
    expect(screen.queryByText('En ny version finns.')).toBeNull();
  });
});
