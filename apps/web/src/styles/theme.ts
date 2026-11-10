export type Theme = 'light' | 'dark';

const themeKey = 'medconnect-theme';

export function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';

  try {
    const saved = window.localStorage.getItem(themeKey);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Storage can be disabled by browser settings.
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function toggleTheme(theme: Theme): Theme {
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  applyTheme(nextTheme);

  try {
    window.localStorage.setItem(themeKey, nextTheme);
  } catch {
    // The selection still applies for the current page.
  }

  return nextTheme;
}
