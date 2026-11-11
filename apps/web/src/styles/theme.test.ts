import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, getInitialTheme, toggleTheme } from './theme';

describe('theme', () => {
  const themeKey = 'medconnect-theme';
  const classList = { toggle: vi.fn() };
  const storage = new Map<string, string>();
  const localStorage = {
    getItem: vi.fn((key: string) => storage.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => storage.set(key, value)),
  };
  const matchMedia = vi.fn(() => ({ matches: false }));

  beforeEach(() => {
    storage.clear();
    vi.clearAllMocks();
    vi.stubGlobal('window', { localStorage, matchMedia });
    vi.stubGlobal('document', { documentElement: { classList } });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('honors a saved preference ahead of the system theme', () => {
    storage.set(themeKey, 'light');
    expect(getInitialTheme()).toBe('light');
    expect(matchMedia).not.toHaveBeenCalled();
  });

  it('uses the system preference when the saved value is invalid or absent', () => {
    storage.set(themeKey, 'invalid');
    matchMedia.mockReturnValueOnce({ matches: true });

    expect(getInitialTheme()).toBe('dark');
    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    storage.clear();
    expect(getInitialTheme()).toBe('light');
  });

  it('applies the initial theme without saving a system default', () => {
    applyTheme('dark');
    expect(classList.toggle).toHaveBeenCalledWith('dark', true);
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });

  it('switches both ways and restores the choice on initialization', () => {
    expect(toggleTheme('light')).toBe('dark');
    expect(classList.toggle).toHaveBeenLastCalledWith('dark', true);
    expect(getInitialTheme()).toBe('dark');

    expect(toggleTheme('dark')).toBe('light');
    expect(classList.toggle).toHaveBeenLastCalledWith('dark', false);
    expect(getInitialTheme()).toBe('light');
  });

  it('switches themes even when storage is unavailable', () => {
    vi.stubGlobal('window', {
      matchMedia,
      get localStorage() { throw new Error('Storage unavailable'); },
    });

    expect(getInitialTheme()).toBe('light');
    expect(toggleTheme('light')).toBe('dark');
    expect(classList.toggle).toHaveBeenCalledWith('dark', true);
  });
});
