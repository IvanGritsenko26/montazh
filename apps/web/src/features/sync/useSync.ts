import { useEffect } from 'react';
import { refreshAccount, useAccount } from '@/stores/account';
import { syncNow } from './sync';

/** Обновляет тариф с сервера и синхронизирует данные: при открытии, раз в минуту и при уходе со вкладки. */
export function useAccountSync() {
  const user = useAccount((s) => s.user);
  const paid = !!user && user.plan !== 'free';
  useEffect(() => { void refreshAccount(); }, []);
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
