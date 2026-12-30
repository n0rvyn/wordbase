import { describe, it, expect } from 'vitest';
import {
  readPrefs,
  mergePrefs,
  nextTheme,
  resolveTheme,
  resolveAccent,
  displayAccent,
  DEFAULT_THEME,
  DEFAULT_ACCENT,
  DARK_DEFAULT_ACCENT,
  themePreference,
  ACCENTS,
  isValidAccent,
  persistAccent,
} from './theme';

describe('readPrefs', () => {
  it('parses a valid stored blob', () => {
    expect(readPrefs('{"theme":"dark","accent":"#7088FF"}')).toEqual({
      theme: 'dark',
      accent: '#7088FF',
    });
  });
  it('returns {} for null (nothing stored yet)', () => {
    expect(readPrefs(null)).toEqual({});
  });
  it('returns {} for malformed JSON instead of throwing', () => {
    expect(readPrefs('{not json')).toEqual({});
  });
  it('returns {} for non-object JSON (number)', () => {
    expect(readPrefs('42')).toEqual({});
  });
  it('returns {} for array JSON', () => {
    expect(readPrefs('[1,2,3]')).toEqual({});
  });
});

describe('nextTheme', () => {
  it('flips light to dark', () => expect(nextTheme('light')).toBe('dark'));
  it('flips dark to light', () => expect(nextTheme('dark')).toBe('light'));
  it('treats an unknown/empty current as dark', () => expect(nextTheme('')).toBe('dark'));
});

describe('resolve* defaults', () => {
  it('resolveTheme falls back to default when absent', () =>
    expect(resolveTheme({})).toBe(DEFAULT_THEME));
  it('resolveAccent falls back to default when absent', () =>
    expect(resolveAccent({})).toBe(DEFAULT_ACCENT));
  it('resolveTheme uses the stored value', () =>
    expect(resolveTheme({ theme: 'dark' })).toBe('dark'));
  it('resolveAccent uses the stored value', () =>
    expect(resolveAccent({ accent: '#abcdef' })).toBe('#abcdef'));
});

describe('mergePrefs', () => {
  it('preserves accent when only the theme changes', () => {
    expect(mergePrefs({ theme: 'light', accent: '#abcdef' }, { theme: 'dark' })).toEqual({
      theme: 'dark',
      accent: '#abcdef',
    });
  });
});

describe('ACCENTS', () => {
  it('has length 5', () => expect(ACCENTS).toHaveLength(5));
  it('first entry is the default accent', () =>
    expect(ACCENTS[0].value).toBe(DEFAULT_ACCENT));
  it('contains the default accent somewhere in the list', () =>
    expect(ACCENTS.some(a => a.value === DEFAULT_ACCENT)).toBe(true));
});

describe('isValidAccent', () => {
  it('returns true for a known accent (#0E7C66 Emerald)', () =>
    expect(isValidAccent('#0E7C66')).toBe(true));
  it('returns false for an arbitrary hex (#ffffff)', () =>
    expect(isValidAccent('#ffffff')).toBe(false));
  it('returns false for an empty string', () =>
    expect(isValidAccent('')).toBe(false));
});

describe('persistAccent', () => {
  it('preserves existing theme while updating accent', () => {
    const result = JSON.parse(persistAccent('{"theme":"dark","accent":"#3457B6"}', '#0E7C66'));
    expect(result.theme).toBe('dark');
    expect(result.accent).toBe('#0E7C66');
  });
  it('handles null raw (no prior stored prefs)', () => {
    const result = JSON.parse(persistAccent(null, '#2C4EE0'));
    expect(result.accent).toBe('#2C4EE0');
    expect(result.theme).toBeUndefined();
  });
  it('round-trip: resolveAccent(readPrefs(persistAccent(...))) === the target accent', () => {
    const raw = '{"theme":"light","accent":"#3457B6"}';
    expect(resolveAccent(readPrefs(persistAccent(raw, '#B4612A')))).toBe('#B4612A');
  });
});

describe('cross-reload persistence round-trip', () => {
  it('a toggled theme survives a simulated page reload', () => {
    // In-memory stand-in for localStorage.
    let store: string | null = null;
    const getItem = () => store;
    const setItem = (v: string) => {
      store = v;
    };

    // First load: nothing stored -> bootstrap resolves the default.
    let prefs = readPrefs(getItem());
    expect(resolveTheme(prefs)).toBe('light');

    // User clicks the toggle (mirrors BaseLayout's toggle handler).
    const current = resolveTheme(prefs); // 'light'
    const theme = nextTheme(current); // 'dark'
    const accent = resolveAccent(prefs); // default accent
    setItem(JSON.stringify(mergePrefs(prefs, { theme, accent })));

    // Reload: bootstrap re-reads localStorage.
    prefs = readPrefs(getItem());
    expect(resolveTheme(prefs)).toBe('dark');
    expect(resolveAccent(prefs)).toBe(DEFAULT_ACCENT);

    // Toggle again -> back to light, accent still preserved.
    const theme2 = nextTheme(resolveTheme(prefs)); // 'light'
    setItem(JSON.stringify(mergePrefs(prefs, { theme: theme2, accent: resolveAccent(prefs) })));
    prefs = readPrefs(getItem());
    expect(resolveTheme(prefs)).toBe('light');
    expect(resolveAccent(prefs)).toBe(DEFAULT_ACCENT);
  });

  it('a custom accent persists alongside theme toggles', () => {
    let store: string | null = JSON.stringify({ theme: 'dark', accent: '#7088FF' });
    const getItem = () => store;
    const setItem = (v: string) => {
      store = v;
    };

    let prefs = readPrefs(getItem());
    expect(resolveAccent(prefs)).toBe('#7088FF');

    // Toggle theme; accent must stay #7088FF.
    const theme = nextTheme(resolveTheme(prefs)); // 'light'
    setItem(JSON.stringify(mergePrefs(prefs, { theme, accent: resolveAccent(prefs) })));
    prefs = readPrefs(getItem());
    expect(resolveTheme(prefs)).toBe('light');
    expect(resolveAccent(prefs)).toBe('#7088FF');
  });
});


describe('system appearance', () => {
  it('follows OS changes only for system or absent preferences', () => {
    expect(themePreference({})).toBe('system');
    expect(resolveTheme({}, true)).toBe('dark');
    expect(resolveTheme({ theme: 'system' }, false)).toBe('light');
    expect(resolveTheme({ theme: 'system' }, true)).toBe('dark');
    expect(resolveTheme({ theme: 'light' }, true)).toBe('light');
    expect(resolveTheme({ theme: 'dark' }, false)).toBe('dark');
  });
  it('recovers malformed old choices and preserves explicit legacy preferences', () => {
    expect(themePreference({ theme: 'garbage' })).toBe('system');
    expect(resolveTheme({ theme: 'garbage' }, true)).toBe('dark');
    expect(themePreference(readPrefs('{"theme":"light","lang":"en","accent":"#3457B6"}'))).toBe('light');
    expect(mergePrefs({ lang: 'en', accent: '#3457B6' }, { theme: 'system' })).toEqual({lang: 'en', accent: '#3457B6', theme: 'system'});
  });
  it('uses the readable accent for the effective theme without replacing a custom color', () => {
    expect(resolveAccent({}, 'dark')).toBe(DARK_DEFAULT_ACCENT);
    expect(resolveAccent({}, 'light')).toBe(DEFAULT_ACCENT);
    expect(resolveAccent({ accent: '#3457B6' }, 'dark')).toBe('#3457B6');
  });
});

describe('legacy swatches at paint time', () => {
  function luminance(hex: string) {
    return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
      const c = parseInt(hex.slice(i * 2 + 1, i * 2 + 3), 16) / 255;
      return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
  }

  it('keeps all historic swatches readable on both dark backgrounds and unchanged in light mode', () => {
    for (const color of ['#3457B6', ...ACCENTS.map(a => a.value)]) {
      const dark = displayAccent(color, 'dark');
      for (const paper of ['#191c1a', '#0B0B0D']) {
        expect((luminance(dark) + 0.05) / (luminance(paper) + 0.05)).toBeGreaterThanOrEqual(4.5);
      }
      expect(displayAccent(color, 'light')).toBe(color);
    }
    expect(displayAccent('#3f3f46', 'dark')).toBe(displayAccent('#3F3F46', 'dark'));
    expect(displayAccent('#abcdef', 'dark')).toBe('#abcdef');
  });
});
