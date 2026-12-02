import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { miniAppSignIn, refreshAccount, useAccount } from '@/stores/account';
import { inMiniApp, setBackButton } from '@/features/platform/platform';
import { syncNow } from './sync';

/** Обновляет тариф с сервера и синхронизирует данные: при открытии, раз в минуту и при уходе со вкладки. */
export function useAccountSync() {
  const user = useAccount((s) => s.user);
  const paid = !!user && user.plan !== 'free';
  useEffect(() => { void (inMiniApp() ? miniAppSignIn() : refreshAccount()); }, []);
  useEffect(() => {
    if (!paid) return;
    const go = () => { if (navigator.onLine) syncNow().catch(() => undefined); };
    go();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') go(); }, 60_000);
    const onVis = () => { if (document.visibilityState === 'hidden') go(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', go);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', go); };
  }, [paid]);
}

/** Кнопка «Назад» мессенджера повторяет историю приложения. */
export function usePlatformBackButton() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!inMiniApp()) return;
    return setBackButton(pathname !== '/home', () => navigate(-1));
  }, [pathname, navigate]);
}
