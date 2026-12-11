import { act, render, screen } from '@testing-library/react-native';
import { ERROR_CODES } from '@bokstavsjakt/game-core';
import { Text } from 'react-native';

import { resetStores } from '../../test/utils';
import { CLIENT_ERROR_CODES } from '../api/errors';
import { useSettings } from '../stores/settings';
import { en } from './en';
import {
  dictionaries,
  errorMessage,
  interpolate,
  makeT,
  pluralForm,
  t,
  translate,
  useLanguage,
  useT,
} from './index';
import { sv } from './sv';
import type { Dictionary } from './types';

afterEach(resetStores);

function leafPaths(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
    leafPaths(v, prefix ? `${prefix}.${k}` : k),
  );
}

describe('dictionaries', () => {
  it('en has exactly the sv key set', () => {
    expect(leafPaths(en).sort()).toEqual(leafPaths(sv).sort());
  });

  it('every entry is non-empty and keeps the same placeholders', () => {
    const svPaths = leafPaths(sv);
    for (const path of svPaths) {
      const a = translate('sv', path as never, {});
      const b = translate('en', path as never, {});
      expect(a.trim()).not.toBe('');
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
      expect(ph(b)).toEqual(ph(a));
    }
  });

  it('is type-checked against sv', () => {
    // @ts-expect-error a missing key is a type error
    const missing: Dictionary = { ...en, home: {} };
    // @ts-expect-error an unknown key is a type error
    t('home.doesNotExist');
    expect(missing).toBeDefined();
  });
});

describe('translate', () => {
  it('interpolates parameters', () => {
    expect(translate('sv', 'a11y.letterTile', { letter: 'Ö' })).toBe('Bokstaven Ö');
    expect(translate('en', 'a11y.avatar', { name: 'Åsa' })).toBe('Avatar of Åsa');
    expect(interpolate('Hej {name} {x}', { name: 'Alex' })).toBe('Hej Alex {x}');
    expect(interpolate('Hej')).toBe('Hej');
  });

  it('picks plural forms from _one/_other keys', () => {
    expect(translate('en', 'common.players', { count: 1 })).toBe('1 player');
    expect(translate('en', 'common.players', { count: 0 })).toBe('0 players');
    expect(translate('sv', 'common.players', { count: 3 })).toBe('3 spelare');
    expect(translate('en', 'common.players')).toBe('common.players');
    expect(pluralForm(-1)).toBe('one');
  });

  it('has friendly copy for every API error code', () => {
    const tr = makeT('sv');
    for (const code of [...ERROR_CODES, ...CLIENT_ERROR_CODES]) {
      const msg = errorMessage(tr, code);
      expect(msg).not.toBe(`error.${code}`);
      expect(msg).not.toContain('_');
      // BJ-410: no raw placeholder when the caller has no value for it.
      expect(msg).not.toMatch(/\{\w+\}/u);
    }
    expect(errorMessage(tr, 'banned', { until: '12:00' })).toContain('12:00');
  });

  it('returns the key for unknown paths (bad data)', () => {
    expect(translate('sv', 'nope.key' as never)).toBe('nope.key');
    expect(translate('sv', 'common' as never)).toBe('common');
  });

  it('falls back to Swedish when a language lacks a value', () => {
    const original = dictionaries.en.common.back;
    (dictionaries.en.common as { back?: string }).back = undefined;
    try {
      expect(translate('en', 'common.back')).toBe(sv.common.back);
    } finally {
      dictionaries.en.common.back = original;
    }
  });

  it('t() follows the Settings language', () => {
    expect(t('common.back')).toBe('Tillbaka');
    useSettings.setState({ language: 'en' }); // the mechanism; English is hidden in Settings
    expect(t('common.back')).toBe('Back');
    expect(makeT('sv')('common.points', { count: 2 })).toBe('2 p');
  });
});

describe('useT', () => {
  function Probe() {
    const tr = useT();
    const lang = useLanguage();
    return (
      <Text>
        {tr('common.back')}/{lang}
      </Text>
    );
  }

  it('switches language at runtime without restart', async () => {
    await render(<Probe />);
    expect(screen.getByText('Tillbaka/sv')).toBeOnTheScreen();
    await act(() => useSettings.setState({ language: 'en' }));
    expect(screen.getByText('Back/en')).toBeOnTheScreen();
  });
});
