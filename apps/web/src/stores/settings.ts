import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'system' | 'light' | 'dark';

interface SettingsState {
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** Сколько расчётов открыто — для показа подсказки установки после 2-го */
  calcRuns: number;
  bumpCalcRuns: () => void;
  installDismissedAt: number | null;
  dismissInstall: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
      calcRuns: 0,
      bumpCalcRuns: () => set((s) => ({ calcRuns: s.calcRuns + 1 })),
      installDismissedAt: null,
      dismissInstall: () => set({ installDismissedAt: Date.now() }),
    }),
    { name: 'montazh-settings' },
  ),
);

/** Применяет тему к <html> и к meta theme-color. */
export function applyTheme(theme: Theme): void {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute('content', dark ? '#0B0D0E' : '#F2F4F7');
}
