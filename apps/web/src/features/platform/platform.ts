/**
 * Один код — три упаковки: PWA, Telegram Mini App, MAX Mini App.
 * Всё платформенное — только здесь; экраны и расчётное ядро о платформе не знают.
 * Скрипты платформ грузятся, только если приложение открыто внутри мессенджера
 * (параметры запуска в #hash), поэтому PWA не тормозит. Нет метода — обычное поведение PWA.
 */
import { applyTheme, useSettings } from '@/stores/settings';

export type Platform = 'pwa' | 'telegram' | 'max';

interface BackButton { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void }
interface TgWebApp {
  initData: string;
  initDataUnsafe?: { start_param?: string };
  colorScheme?: 'light' | 'dark';
  ready?(): void;
  expand?(): void;
  BackButton?: BackButton;
  HapticFeedback?: { notificationOccurred(t: 'success' | 'error' | 'warning'): void };
  openLink?(url: string): void;
  openTelegramLink?(url: string): void;
  openInvoice?(url: string, cb: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void): void;
  onEvent?(e: string, cb: () => void): void;
}
interface MaxWebApp {
  initData: string;
  initDataUnsafe?: { start_param?: string };
  ready?(): void;
  BackButton?: BackButton;
  HapticFeedback?: { notificationOccurred(t: 'success' | 'error' | 'warning'): void };
  openLink?(url: string): void;
  shareMaxContent?(p: { text?: string; link?: string }): Promise<{ status: 'shared' | 'cancelled' }>;
}
declare global {
  interface Window { Telegram?: { WebApp?: TgWebApp }; WebApp?: MaxWebApp }
}

const SCRIPTS: Record<Exclude<Platform, 'pwa'>, string> = {
  telegram: 'https://telegram.org/js/telegram-web-app.js',
  max: 'https://st.max.ru/js/max-web-app.js',
};
const KEY = 'montazh-platform';

/** По параметрам запуска: Telegram кладёт tgWebAppData, MAX — WebAppData (dev.max.ru/docs/webapps/validation). */
export function detectPlatform(hash: string, remembered: string | null): Platform {
  if (/(^#|&)tgWebAppData=/.test(hash)) return 'telegram';
  if (/(^#|&)WebAppData=/.test(hash)) return 'max';
  return remembered === 'telegram' || remembered === 'max' ? remembered : 'pwa';
}

let current: Platform = 'pwa';
let ready: Promise<void> = Promise.resolve();

export const platform = (): Platform => current;
export const inMiniApp = (): boolean => current !== 'pwa';
const tg = () => (current === 'telegram' ? window.Telegram?.WebApp : undefined);
const mx = () => (current === 'max' ? window.WebApp : undefined);
const bridge = (): TgWebApp | MaxWebApp | undefined => tg() ?? mx();

export function initPlatform(): Promise<void> {
  if (typeof window === 'undefined') return ready;
  let remembered: string | null = null;
  try { remembered = sessionStorage.getItem(KEY); } catch { /* приватный режим */ }
  current = detectPlatform(window.location.hash, remembered);
  if (current === 'pwa') return ready;
  try { sessionStorage.setItem(KEY, current); } catch { /* ничего */ }
  document.documentElement.dataset.platform = current;
  const p = current;
  ready = new Promise<void>((resolve) => {
    const s = document.createElement('script');
    s.src = SCRIPTS[p];
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
    window.setTimeout(resolve, 5000);
  }).then(() => {
    const b = bridge();
    b?.ready?.();
    tg()?.expand?.();
    const scheme = tg()?.colorScheme;
    if (scheme && useSettings.getState().theme === 'system') applyTheme(scheme);
  });
  return ready;
}

export const platformReady = () => ready;
export const initData = (): string => bridge()?.initData ?? '';
export const startParam = (): string | null => bridge()?.initDataUnsafe?.start_param ?? null;

export function setBackButton(visible: boolean, onClick: () => void): () => void {
  const bb = bridge()?.BackButton;
  if (!bb) return () => undefined;
  if (visible) {
    bb.show();
    bb.onClick(onClick);
  } else bb.hide();
  return () => bb.offClick(onClick);
}

export function haptic(kind: 'success' | 'error' = 'success'): void {
  try { bridge()?.HapticFeedback?.notificationOccurred(kind); } catch { /* нет вибро */ }
}

/** Внешняя ссылка: в мессенджере — во внешнем браузере, иначе новая вкладка. */
export function openExternal(url: string): void {
  const b = bridge();
  if (b?.openLink) b.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

/** «Поделиться» средствами мессенджера. null — платформа не умеет, пусть работает Web Share. */
export async function platformShare(text: string, url?: string): Promise<'shared' | 'failed' | null> {
  const t = tg();
  if (t?.openTelegramLink) {
    t.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url ?? '')}&text=${encodeURIComponent(text)}`);
    return 'shared';
  }
  const m = mx();
  if (m?.shareMaxContent) {
    try {
      const r = await m.shareMaxContent({ text, link: url });
      return r.status === 'shared' ? 'shared' : 'failed';
    } catch { return null; }
  }
  return null;
}

/** Счёт в Telegram Stars. */
export function openStarsInvoice(link: string): Promise<'paid' | 'cancelled' | 'failed' | 'pending'> {
  return new Promise((resolve) => {
    const t = tg();
    if (!t?.openInvoice) return resolve('failed');
    t.openInvoice(link, resolve);
  });
}
