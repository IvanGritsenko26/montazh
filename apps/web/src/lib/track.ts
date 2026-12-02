/**
 * Цели Яндекс.Метрики. Скрипт подключается только при VITE_YM_ID
 * (hard_rules: никаких других трекеров). Без переменной вызов ничего не делает.
 */
declare global {
  interface Window { ym?: (id: number, action: string, goal: string, params?: unknown) => void }
}

export function track(goal: string, path?: string): void {
  const id = Number(import.meta.env.VITE_YM_ID);
  if (!id || typeof window === 'undefined' || !window.ym) return;
  try { window.ym(id, 'reachGoal', goal, path ? { path } : undefined); } catch { /* метрика не должна ломать приложение */ }
}

export function loadMetrika(): void {
  const id = import.meta.env.VITE_YM_ID;
  if (!id || typeof document === 'undefined') return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://mc.yandex.ru/metrika/tag.js';
  s.onload = () => window.ym?.(Number(id), 'init', '{"clickmap":false,"trackLinks":true,"accurateTrackBounce":true}' as unknown as string);
  document.head.appendChild(s);
}
