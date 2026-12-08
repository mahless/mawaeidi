import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'mawaeidi-theme';

function getSystemTheme(): ResolvedTheme {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

function getInitialPreference(): ThemePreference {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
  }
  return 'system';
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemePreference>(getInitialPreference);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const syncSystemTheme = () => {
      setSystemTheme(mediaQuery.matches ? 'dark' : 'light');
    };

    syncSystemTheme();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncSystemTheme();
      }
    };

    window.addEventListener('focus', syncSystemTheme);
    document.addEventListener('visibilitychange', handleVisibility);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncSystemTheme);
      return () => {
        mediaQuery.removeEventListener('change', syncSystemTheme);
        window.removeEventListener('focus', syncSystemTheme);
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }

    // Legacy Safari fallback
    mediaQuery.addListener(syncSystemTheme);
    return () => {
      mediaQuery.removeListener(syncSystemTheme);
      window.removeEventListener('focus', syncSystemTheme);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme, resolvedTheme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const effective = prev === 'system' ? systemTheme : prev;
      return effective === 'dark' ? 'light' : 'dark';
    });
  }, [systemTheme]);

  return { theme, resolvedTheme, setTheme, toggleTheme };
}
