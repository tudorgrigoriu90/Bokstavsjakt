/**
 * Accessibility audit (BJ-315, NFR-ACC-1..5). Renders every route and every room state and
 * checks each interactive element:
 *  - it has a name for TalkBack (its accessibilityLabel or its visible text), in Swedish:
 *    never empty and never a raw i18n key;
 *  - it never has a fixed height, so its text can grow to the 200 % font scale (Text caps at
 *    maxFontSizeMultiplier 2) without being clipped; heights are minHeight only.
 * Contrast (light/dark) is covered by theme/tokens.test.ts, reduced motion by LetterReveal.test.
 */
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import DailyRoute from '../../app/daily/index';
import DailyLeaderboardRoute from '../../app/daily/leaderboard';
import HomeRoute from '../../app/index';
import JoinRoute from '../../app/join';
import AgeRoute from '../../app/onboarding/age';
import ConsentRoute from '../../app/onboarding/consent';
import IntroRoute from '../../app/onboarding/index';
import OnboardingProfileRoute from '../../app/onboarding/profile';
import EditProfileRoute from '../../app/profile/edit';
import ProfileRoute from '../../app/profile/index';
import RoomRoute from '../../app/room/[id]/index';
import RoomSettingsRoute from '../../app/room/[id]/settings';
import CategoriesRoute from '../../app/room/create/categories';
import CreateRoomRoute from '../../app/room/create/index';
import AboutRoute from '../../app/settings/about';
import BlockedRoute from '../../app/settings/blocked';
import SettingsRoute from '../../app/settings/index';
import LicensesRoute from '../../app/settings/licenses';
import PassRoute from '../../app/pass';
import PublicRoute from '../../app/public';
import SoloRoute from '../../app/solo';
import StoreRoute from '../../app/store';
import { useEntitlements } from '../../src/stores/entitlements';
import { useRoom } from '../../src/stores/room';
import { useSession } from '../../src/stores/session';
import { useSettings } from '../../src/stores/settings';
import { useAppVersion } from '../../src/version/appVersion';
import { installRoomChannel, ME, OTHER, ROOM_ID, stateSnapshot } from '../room';
import { completeOnboarding, fakeSupabase, resetStores, testProfile } from '../utils';

const INTERACTIVE = new Set([
  'button',
  'link',
  'radio',
  'switch',
  'checkbox',
  'tab',
  'adjustable',
  'togglebutton',
  'combobox',
  'menuitem',
]);
const I18N_KEY = /^[a-z][A-Za-z]*(\.[A-Za-z_]+)+$/u;

/** The rendered host tree, as `screen.toJSON()` returns it. */
interface Node {
  type: string;
  props: Record<string, unknown>;
  children: (Node | string)[] | null;
}

function textOf(node: Node | string): string {
  if (typeof node === 'string') return node;
  return (node.children ?? []).map(textOf).join('');
}

function walk(node: Node | string | null, out: Node[]): void {
  if (!node || typeof node === 'string') return;
  out.push(node);
  for (const child of node.children ?? []) walk(child, out);
}

/**
 * A fixed height is fine only when every text inside that scales is a single line whose line
 * height, doubled, still fits (e.g. the 56 dp lobby rows, fixed for list virtualisation).
 */
function fitsAtDoubleScale(control: Node, height: number): boolean {
  const inner: Node[] = [];
  walk(control, inner);
  return inner
    .filter((t) => t.type === 'Text' && t.props.allowFontScaling !== false)
    .every((t) => {
      const lh = (StyleSheet.flatten(t.props.style as never) as { lineHeight?: number } | undefined)
        ?.lineHeight;
      return t.props.numberOfLines === 1 && lh !== undefined && lh * 2 <= height;
    });
}

function audit(where: string): string[] {
  const json = screen.toJSON() as Node | Node[] | null;
  const nodes: Node[] = [];
  for (const root of Array.isArray(json) ? json : [json]) walk(root, nodes);
  const problems: string[] = [];
  let interactive = 0;
  for (const n of nodes) {
    const role = n.props.accessibilityRole as string | undefined;
    const isInput = n.type === 'TextInput';
    if (!isInput && !(role && INTERACTIVE.has(role))) continue;
    interactive += 1;
    const label = n.props.accessibilityLabel as string | undefined;
    const name = (label ?? (isInput ? '' : textOf(n))).trim();
    if (name === '') problems.push(`${where}: ${role ?? n.type} without a name`);
    else if (I18N_KEY.test(name)) problems.push(`${where}: untranslated "${name}"`);
    const style = StyleSheet.flatten(n.props.style as never) as { height?: unknown } | undefined;
    if (typeof style?.height === 'number' && !isInput && !fitsAtDoubleScale(n, style.height))
      problems.push(`${where}: "${name}" has a fixed height ${style.height} (clips at 200 %)`);
  }
  if (interactive === 0) problems.push(`${where}: rendered no interactive element (did it load?)`);
  return problems;
}

const ROUTES = {
  index: HomeRoute,
  'daily/index': DailyRoute,
  'daily/leaderboard': DailyLeaderboardRoute,
  join: JoinRoute,
  'onboarding/index': IntroRoute,
  'onboarding/profile': OnboardingProfileRoute,
  'onboarding/age': AgeRoute,
  'onboarding/consent': ConsentRoute,
  'profile/index': ProfileRoute,
  'profile/edit': EditProfileRoute,
  'room/[id]/index': RoomRoute,
  'room/[id]/settings': RoomSettingsRoute,
  'room/create/index': CreateRoomRoute,
  'room/create/categories': CategoriesRoute,
  'settings/index': SettingsRoute,
  'settings/about': AboutRoute,
  'settings/blocked': BlockedRoute,
  'settings/licenses': LicensesRoute,
  pass: PassRoute,
  public: PublicRoute,
  solo: SoloRoute,
  store: StoreRoute,
};

const CATEGORIES = ['Stad', 'Land', 'Djur'].map((name) => ({
  id: null,
  name,
  custom: false,
  dict: null,
}));

function serve(room = stateSnapshot('LOBBY', { round: null })) {
  const fake = fakeSupabase({
    get_daily: () => ({ date: '2026-12-01', letter: 'R', categories: CATEGORIES, played: false }),
    get_daily_leaderboard: () => ({
      top: [{ rank: 1, userId: OTHER, nickname: 'Ugglan', avatar: 'a01', points: 30 }],
      me: null,
      friends: [],
      final: true,
    }),
    get_my_stats: () => ({
      gamesPlayed: 3,
      wins: 1,
      averageRoundPoints: 20,
      bestRound: 40,
      mostUsedLetter: 'K',
      dailyStreak: 2,
    }),
    get_entitlements: () => ({
      pro: false,
      packs: [],
      allPacks: false,
      club: false,
      clubExpiresAt: null,
    }),
    list_blocks: () => ({ blocks: [] }),
    list_public_rooms: () => ({
      rooms: [
        {
          code: 'ABC234',
          playerCount: 3,
          maxPlayers: 8,
          inGame: false,
          rounds: 5,
          categoryCount: 8,
        },
      ],
    }),
    list_category_sets: () => ({ sets: [] }),
    get_room_snapshot: () => room,
    get_review: () => ({
      categoryIndex: 0,
      groups: [
        {
          key: 'örebro',
          display: 'Örebro',
          userIds: [ME, OTHER],
          knownWord: true,
          autoInvalid: null,
          outcome: null,
        },
      ],
    }),
  });
  return installRoomChannel(fake.client);
}

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  completeOnboarding();
  useSession.setState({
    status: 'ready',
    userId: ME,
    profile: testProfile({ userId: ME, nickname: 'Kim', avatar: 'a01', ageConfirmed: true }),
  });
  useEntitlements.setState({ pro: false, packs: [], allPacks: false, loaded: true });
});
afterEach(() => {
  useRoom.getState().leave();
  resetStores();
  jest.restoreAllMocks();
});

async function visit(url: string, room?: ReturnType<typeof stateSnapshot>): Promise<string[]> {
  const channel = serve(room);
  await renderRouter(ROUTES, { initialUrl: url });
  await act(async () => channel.status('SUBSCRIBED'));
  await act(async () => undefined);
  return audit(url + (room ? ` [${room.room.state}]` : ''));
}

describe('accessibility audit (BJ-315)', () => {
  it.each([
    '/',
    '/daily',
    '/daily/leaderboard',
    '/join',
    '/onboarding',
    '/onboarding/profile',
    '/onboarding/age',
    '/onboarding/consent',
    '/profile',
    '/profile/edit',
    '/room/create',
    '/room/create/categories',
    '/settings',
    '/settings/about',
    '/settings/blocked',
    '/settings/licenses',
    '/pass',
    '/public',
    '/solo',
    '/store',
  ])('%s: every control has a Swedish name and can grow to 200 %%', async (url) => {
    expect(await visit(url)).toEqual([]);
  });

  it('/public with the flag on: the list and Snabbspel are audited, not an empty screen (BJ-410)', async () => {
    useAppVersion.setState({ flags: { publicRooms: true } });
    expect(await visit('/public')).toEqual([]);
    expect(await screen.findByText(/ABC234/)).toBeOnTheScreen();
  });

  it.each([
    'LOBBY',
    'LETTER_REVEAL',
    'ANSWERING',
    'VALIDATING',
    'ROUND_RESULTS',
    'GAME_OVER',
  ] as const)('room %s: every control has a Swedish name and can grow', async (state) => {
    const room = stateSnapshot(state, {
      round: state === 'LOBBY' ? null : {},
      me: { isHost: true },
    });
    expect(await visit(`/room/${ROOM_ID}`, room)).toEqual([]);
  });

  it('room LETTER_REVEAL with reduced motion (Kubi winks, BJ-339) and after a skip', async () => {
    const room = stateSnapshot('LETTER_REVEAL', { round: {}, me: { isHost: true } });
    useSettings.setState({ reduceMotion: true });
    expect(await visit(`/room/${ROOM_ID}`, room)).toEqual([]);
    expect(screen.getByTestId('kubi-wink', { includeHiddenElements: true })).toBeOnTheScreen();
    useSettings.setState({ reduceMotion: false });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Börja skriva' }));
    });
    expect(audit('LETTER_REVEAL landed')).toEqual([]);
  });

  it('the audit itself catches an unnamed control, a raw key and a fixed height', () => {
    const nodes = (children: unknown[]) => ({ type: 'View', props: {}, children }) as never;
    const spy = jest.spyOn(screen, 'toJSON').mockReturnValue(
      nodes([
        { type: 'View', props: { accessibilityRole: 'button' }, children: [] },
        { type: 'View', props: { accessibilityRole: 'button' }, children: ['home.title'] },
        {
          type: 'View',
          props: { accessibilityRole: 'button', style: { height: 40 } },
          children: [{ type: 'Text', props: { style: { lineHeight: 24 } }, children: ['Spela'] }],
        },
        {
          type: 'View',
          props: { accessibilityRole: 'button', style: { height: 56 } },
          children: [
            {
              type: 'Text',
              props: { numberOfLines: 1, style: { lineHeight: 24 } },
              children: ['Rad'],
            },
            { type: 'Text', props: { allowFontScaling: false }, children: ['✓'] },
          ],
        },
        { type: 'TextInput', props: {}, children: null },
      ]),
    );
    expect(audit('test')).toEqual([
      'test: button without a name',
      'test: untranslated "home.title"',
      'test: "Spela" has a fixed height 40 (clips at 200 %)',
      'test: TextInput without a name',
    ]);
    spy.mockReturnValue(nodes([]));
    expect(audit('empty')).toEqual(['empty: rendered no interactive element (did it load?)']);
  });
});
