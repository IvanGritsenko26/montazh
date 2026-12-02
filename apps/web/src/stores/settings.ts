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
  /** Последние открытые расчёты (id калькулятора), новые первыми */
  recentCalcs: string[];
  pushRecent: (id: string) => void;
  /** Прошёл онбординг или открыл приложение — корень «/» ведёт сразу на /home */
  onboarded: boolean;
  setOnboarded: () => void;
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
      onboarded: false,
      setOnboarded: () => set({ onboarded: true }),
      recentCalcs: [],
      pushRecent: (id) => set((s) => ({ recentCalcs: [id, ...s.recentCalcs.filter((x) => x !== id)].slice(0, 3) })),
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
