import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FolderOpen, IdCard, ReceiptText, Star, Upload, Wallet } from 'lucide-react';
import { NORMS_VERSION } from '@montazh/norms-data/version';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { SegGroup } from '@/components/calc-kit/kit';
import { exportBackup, importBackup } from '@/db/schema';
import { useSettings, type Theme } from '@/stores/settings';
import { usePlan } from '@/stores/plan';
import { usePaywall } from '@/features/paywall/paywall';
import { linkWithCode, signOut, useAccount } from '@/stores/account';
import { api } from '@/lib/api';
import { inMiniApp } from '@/features/platform/platform';
import { Input } from '@/components/ui/input';
import { loadState, resetSyncState, syncNow } from '@/features/sync/sync';

function PlanCard() {
  const p = usePlan();
  const show = usePaywall((s) => s.show);
  const name = p.plan === 'brigada' ? '«Бригада»' : p.plan === 'pro' ? 'PRO' : 'Бесплатный';
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="font-semibold">{name}{p.trial ? ' · пробный период' : ''}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {p.daysLeft !== null ? `Осталось ${p.daysLeft} дн. Потом останется бесплатная версия, данные сохранятся.` : p.isPro ? 'Навсегда.' : 'Все калькуляторы, справочник и щит — бесплатно навсегда.'}
      </p>
      {!p.isPro ? <Button className="mt-3 w-full" onClick={() => show('estimate')}>Что даёт PRO</Button> : null}
    </div>
  );
}

/** Один аккаунт на сайте, в Telegram и MAX: код получают в одном месте, вводят в другом. */
function LinkAccounts() {
  const user = useAccount((s) => s.user);
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const getCode = async () => {
    setBusy(true);
    try { setCode((await api<{ code: string }>('/api/auth/link-code', { method: 'POST', body: {} })).code); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Не получилось'); }
    finally { setBusy(false); }
  };
  const enter = async () => {
    setBusy(true);
    setMsg(null);
    try { await linkWithCode(input); setMsg('Готово: аккаунты объединены.'); setInput(''); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Не получилось'); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="text-sm text-muted-foreground">
        {inMiniApp() ? 'Есть аккаунт на сайте или в другом мессенджере? Возьмите там код в «Ещё → Аккаунт» и введите здесь — проекты и PRO станут общими.'
          : `Пользуетесь «Монтажом» в Telegram или MAX? Получите код и введите его там в «Ещё → Аккаунт».${user.telegram ? ' Telegram привязан.' : ''}${user.max ? ' MAX привязан.' : ''}`}
      </p>
      {code ? <p className="text-center font-display text-3xl tracking-[0.3em]" aria-live="polite">{code}</p> : null}
      <div className="flex gap-2">
        <Input inputMode="numeric" maxLength={6} placeholder="Код из 6 цифр" value={input} onChange={(e) => setInput(e.target.value.replace(/\D/g, ''))} aria-label="Код привязки" />
        <Button variant="secondary" disabled={busy || input.length !== 6} onClick={enter}>Ввести</Button>
      </div>
      <Button variant="ghost" className="w-full" disabled={busy} onClick={getCode}>{code ? 'Новый код (действует 10 минут)' : 'Получить код'}</Button>
      {msg ? <p role="status" className="text-sm">{msg}</p> : null}
    </div>
  );
}

function AccountCard() {
  const user = useAccount((s) => s.user);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) {
    return (
      <div className="rounded-lg border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">Войдите, чтобы оплатить PRO и видеть проекты, щиты и сметы на телефоне и компьютере.</p>
        <Link to="/login" className="mt-3 inline-flex h-12 w-full items-center justify-center rounded-lg bg-muted font-medium">Войти или создать аккаунт</Link>
      </div>
    );
  }
  const paid = user.plan !== 'free';
  const last = loadState().at;
  const sync = async () => {
    setBusy(true);
    try {
      await syncNow();
      setSyncMsg('Синхронизировано');
    } catch (e) {
      setSyncMsg(e instanceof Error ? e.message : 'Не получилось');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <p className="font-medium">{user.email ?? (user.telegram ? 'Вход через Telegram' : user.max ? 'Вход через MAX' : user.name)}</p>
      {paid ? (
        <>
          <p className="text-sm text-muted-foreground">{syncMsg ?? (last ? `Синхронизация: ${new Date(last).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Данные синхронизируются автоматически')}</p>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={sync}>{busy ? 'Синхронизирую…' : 'Синхронизировать сейчас'}</Button>
        </>
      ) : <p className="text-sm text-muted-foreground">Синхронизация между устройствами — в PRO. Данные хранятся на этом устройстве.</p>}
      <LinkAccounts />
      {inMiniApp() ? null : (
        <button type="button" className="h-10 text-sm text-muted-foreground underline-offset-2 hover:underline"
          onClick={async () => { await signOut(); resetSyncState(); }}>Выйти</button>
      )}
    </div>
  );
}

export function MoreScreen() {
  const { theme, setTheme } = useSettings();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const download = async () => {
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `montazh-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const restore = async (file: File) => {
    try {
      const n = await importBackup(JSON.parse(await file.text()));
      setMsg(`Восстановлено проектов: ${n}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Не удалось прочитать файл');
    }
  };

  return (
    <div className="space-y-8">
      <TopBar title="Ещё" />
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Проекты</h2>
        <Link to="/projects" className="flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-4"><FolderOpen className="h-5 w-5" />Мои проекты</Link>
 <Link to="/estimate" className="flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-4"><ReceiptText className="h-5 w-5" />Сметы</Link>
        <Link to="/settings/prices" className="flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-4"><Wallet className="h-5 w-5" />Мои расценки</Link>
        <Link to="/favorites" className="flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-4"><Star className="h-5 w-5" />Избранное</Link>
        <Link to="/settings/contractor" className="flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-4"><IdCard className="h-5 w-5" />Шапка исполнителя для документов</Link>
      </section>
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Тема</h2>
        <SegGroup<Theme> options={[{ value: 'system', label: 'Как в системе' }, { value: 'light', label: 'Светлая' }, { value: 'dark', label: 'Тёмная' }]} value={theme} onChange={setTheme} />
        <p className="text-sm text-muted-foreground">Светлая лучше читается на солнце.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Резервная копия</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={download}><Download className="h-4 w-4" />Скачать JSON</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />Восстановить</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = ''; }} />
        </div>
        {msg ? <p className="text-sm" role="status">{msg}</p> : null}
      </section>
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Тариф</h2>
        <PlanCard />
      </section>
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Аккаунт</h2>
        <AccountCard />
      </section>
      <section className="space-y-1 text-xs text-muted-foreground">
        <p>Нормы: {NORMS_VERSION.edition}</p>
        <p>Сверка: {NORMS_VERSION.checkedAt.split('-').reverse().join('.')}</p>
        <p>Версия приложения: {__APP_VERSION__}</p>
      </section>
    </div>
  );
}
