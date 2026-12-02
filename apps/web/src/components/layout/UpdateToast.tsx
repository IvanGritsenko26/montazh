import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';

/** Тост «Доступна новая версия»: обновление только по нажатию (offline_and_sw.update_flow). */
export function UpdateToast() {
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => { reg.update().catch(() => undefined); }, 60 * 60 * 1000);
    },
  });
  if (!needRefresh) return null;
  return (
    <div role="status" className="no-print fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg border border-border bg-card p-3 shadow-lg lg:bottom-6">
      <p className="flex-1 text-sm">Доступна новая версия</p>
      <Button variant="ghost" size="sm" onClick={() => setNeedRefresh(false)}>Позже</Button>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>Обновить</Button>
    </div>
  );
}
