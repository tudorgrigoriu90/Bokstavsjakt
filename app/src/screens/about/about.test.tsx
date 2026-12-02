import type { LicenceEntry } from '@bokstavsjakt/content';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { useToasts } from '@/components/Toast';
import { readAppInfo } from '@/config/appInfo';
import { useSettings } from '@/stores/settings';

import { resetStores } from '../../../test/utils';
import { AboutScreen } from './AboutScreen';
import { groupLicences, LicensesScreen } from './LicensesScreen';

const info = readAppInfo({
  version: '1.0.0',
  android: { versionCode: 42 },
  extra: { pagesBaseUrl: 'https://pages.test/bj', contactEmail: 'hej@test.se' },
});

const fixture: LicenceEntry[] = [
  {
    id: 'font.rubik',
    kind: 'font',
    title: 'Rubik',
    source: 'Google Fonts',
    licence: 'OFL-1.1',
    url: 'https://github.com/googlefonts/rubik',
    retrieved: '2026-12-01',
    count: null,
    status: 'shipped',
    obligations: 'Bundled unmodified.',
  },
  {
    id: 'dict.sv.stad',
    kind: 'dictionary',
    title: 'Svenska städer',
    source: 'Wikidata',
    licence: 'CC0-1.0',
    url: null,
    retrieved: '2026-12-01',
    count: 1200,
    status: 'planned',
  },
];

let openURL: jest.SpyInstance;
beforeEach(() => {
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => {
  openURL.mockRestore();
  resetStores();
  useToasts.setState({ current: null });
});

function renderAbout() {
  const handlers = { onBack: jest.fn(), onOpenLicenses: jest.fn(), onHowToPlay: jest.fn() };
  return { handlers, view: render(<AboutScreen info={info} {...handlers} />) };
}

describe('AboutScreen', () => {
  it('shows version and build', async () => {
    await renderAbout().view;
    expect(screen.getByText('Bokstavsjakt 1.0.0 (42)')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Om appen' })).toBeOnTheScreen();
  });

  it('opens the Swedish privacy policy and terms with labelled links', async () => {
    await renderAbout().view;
    await fireEvent.press(
      screen.getByRole('link', { name: 'Integritetspolicy, öppnas i webbläsaren' }),
    );
    expect(openURL).toHaveBeenCalledWith('https://pages.test/bj/integritet');
    await fireEvent.press(screen.getByRole('link', { name: 'Villkor, öppnas i webbläsaren' }));
    expect(openURL).toHaveBeenCalledWith('https://pages.test/bj/villkor');
  });

  it('uses the English pages when the language is English', async () => {
    useSettings.setState({ language: 'en' });
    await renderAbout().view;
    await fireEvent.press(
      screen.getByRole('link', { name: 'Privacy policy, opens in the browser' }),
    );
    expect(openURL).toHaveBeenCalledWith('https://pages.test/bj/privacy');
    await fireEvent.press(screen.getByRole('link', { name: 'Terms, opens in the browser' }));
    expect(openURL).toHaveBeenCalledWith('https://pages.test/bj/terms');
  });

  it('opens a mail to the contact address', async () => {
    await renderAbout().view;
    expect(screen.getByText('Kontakt: hej@test.se')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Skicka e-post till hej@test.se' }));
    expect(openURL).toHaveBeenCalledWith('mailto:hej@test.se');
  });

  it('navigates to licences, how-to-play and back', async () => {
    const { handlers, view } = renderAbout();
    await view;
    await fireEvent.press(screen.getByRole('button', { name: 'Licenser' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Så spelar du' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(handlers.onOpenLicenses).toHaveBeenCalledTimes(1);
    expect(handlers.onHowToPlay).toHaveBeenCalledTimes(1);
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
  });

  it('shows an error toast when a link cannot be opened', async () => {
    openURL.mockRejectedValueOnce(new Error('no handler'));
    await renderAbout().view;
    await fireEvent.press(
      screen.getByRole('link', { name: 'Integritetspolicy, öppnas i webbläsaren' }),
    );
    expect(useToasts.getState().current).toMatchObject({
      text: 'Det gick inte att öppna länken.',
      tone: 'error',
    });
  });

  it('defaults to the bundled app config', async () => {
    await render(
      <AboutScreen onBack={jest.fn()} onOpenLicenses={jest.fn()} onHowToPlay={jest.fn()} />,
    );
    expect(screen.getByText(/^Bokstavsjakt \d+\.\d+\.\d+ \(.+\)$/)).toBeOnTheScreen();
  });
});

describe('LicensesScreen', () => {
  it('groups fixture entries by kind with licence, source, obligations and links', async () => {
    const onBack = jest.fn();
    await render(<LicensesScreen onBack={onBack} entries={fixture} />);
    expect(screen.getByRole('header', { name: 'Typsnitt' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Ordlistor' })).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Ljud' })).toBeNull();
    expect(screen.getByText('Licens: OFL-1.1')).toBeOnTheScreen();
    expect(screen.getByText('Källa: Wikidata')).toBeOnTheScreen();
    expect(screen.getByText('Bundled unmodified.')).toBeOnTheScreen();
    expect(screen.getByText('Kommer snart')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Rubik, öppnas i webbläsaren' }));
    expect(openURL).toHaveBeenCalledWith('https://github.com/googlefonts/rubik');
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('renders the real generated licence data by default', async () => {
    await render(<LicensesScreen onBack={jest.fn()} />);
    expect(screen.getByText('Nunito Sans (UI text)')).toBeOnTheScreen();
  });

  it('groupLicences orders groups and sorts titles', () => {
    const groups = groupLicences([...fixture].reverse());
    expect(groups.map((g) => g.kind)).toEqual(['font', 'dictionary']);
    expect(groupLicences([])).toEqual([]);
  });
});
