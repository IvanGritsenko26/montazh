import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/stores/settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const WEEK = 7 * 24 * 3600 * 1000;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/** Своя подсказка установки: после 2-го расчёта, не чаще раза в 7 дней. На iOS — инструкция. */
export function InstallPrompt() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const { calcRuns, installDismissedAt, dismissInstall } = useSettings();

  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setEvt(e as BeforeInstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', h);
    window.addEventListener('appinstalled', dismissInstall);
    return () => { window.removeEventListener('beforeinstallprompt', h); window.removeEventListener('appinstalled', dismissInstall); };
  }, [dismissInstall]);

  if (isStandalone() || calcRuns < 2) return null;
  if (installDismissedAt && Date.now() - installDismissedAt < WEEK) return null;
  const ios = isIos();
  if (!evt && !ios) return null;

  return (
    <div className="no-print fixed inset-x-4 bottom-20 z-40 mx-auto max-w-md rounded-lg border border-border bg-card p-4 shadow-lg lg:bottom-6">
      <button type="button" className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center" aria-label="Закрыть" onClick={dismissInstall}><X className="h-4 w-4" /></button>
      <p className="pr-8 font-semibold">Поставьте «Монтаж» на экран телефона</p>
      {ios ? (
        <p className="mt-1 text-sm text-muted-foreground">Safari: «Поделиться» → «На экран „Домой“». Расчёты будут работать без сети.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Открывается без браузера и считает без сети.</p>
          <Button className="mt-3 w-full" onClick={async () => { await evt!.prompt(); dismissInstall(); }}>Установить</Button>
        </>
      )}
    </div>
  );
}
