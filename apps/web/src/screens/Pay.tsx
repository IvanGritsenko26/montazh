/**
 * Оплата тарифа: вход → способ (СБП через Т-Банк, карта через ЮKassa) → страница банка →
 * возврат сюда с ?order= и опрос статуса. Без ключей на сервере — демо-режим.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { BRIGADA_PRICES, PRO_PRICES, type BillingPeriod } from '@montazh/shared';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { track } from '@/lib/track';
import { SELLER } from '@/lib/seller';
import { useAccount, type AccountUser } from '@/stores/account';
import { AuthForm } from './Login';

type Method = 'sbp' | 'card';
interface Methods { sbp: boolean; card: boolean; demo: boolean }
interface InitRes { orderId: string; amount: number; demo: boolean; paymentUrl: string | null }
interface StateRes { status: 'pending' | 'paid' | 'canceled'; demo: boolean; paymentUrl: string | null; user: AccountUser | null }

export function PayScreen() {
  const [q] = useSearchParams();
  const order = q.get('order');
  return (
    <div className="max-w-md space-y-4">
      <TopBar title="Оплата" back />
      {order ? <PayResult orderId={order} failed={q.get('fail') === '1'} /> : <PayForm />}
    </div>
  );
}

function PayForm() {
  const [q] = useSearchParams();
  const user = useAccount((s) => s.user);
  const plan = q.get('plan') === 'brigada' ? 'brigada' : 'pro';
  const [period, setPeriod] = useState<BillingPeriod>(plan === 'brigada' ? 'year' : ((q.get('period') as BillingPeriod) ?? 'year'));
  const [method, setMethod] = useState<Method>(q.get('method') === 'card' ? 'card' : 'sbp');
  const [methods, setMethods] = useState<Methods | null>(null);
  const [email, setEmail] = useState(user?.email ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [demoOrder, setDemoOrder] = useState<InitRes | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    api<Methods>('/api/billing/methods').then(setMethods).catch(() => setMethods({ sbp: false, card: false, demo: false }));
  }, []);
  useEffect(() => { if (user?.email && !email) setEmail(user.email); }, [user, email]);

  const price = plan === 'brigada' ? BRIGADA_PRICES[0]! : PRO_PRICES.find((p) => p.period === period) ?? PRO_PRICES[0]!;
  const name = plan === 'brigada' ? '«Бригада»' : 'PRO';

  if (!user) {
    return (
      <div className="space-y-4">
        <Summary name={name} label={price.label} hint={price.hint} />
        <AuthForm title="Создайте аккаунт или войдите: оплата привяжется к нему, PRO будет работать на всех ваших устройствах." onDone={() => undefined} />
      </div>
    );
  }

  if (methods && !methods.sbp && !methods.card && !methods.demo) {
    return (
      <div className="space-y-3">
        <Summary name={name} label={price.label} hint={price.hint} />
        <p className="text-muted-foreground">Оплата временно недоступна. Напишите нам — подключим вручную: <a className="underline" href={`mailto:${SELLER.email}`}>{SELLER.email}</a></p>
      </div>
    );
  }

  const start = async () => {
    setBusy(true);
    setErr(null);
    track('pay_start', `${plan}_${period}_${method}`);
    try {
      const r = await api<InitRes>('/api/billing/init', { body: { plan, period, method, email: email || undefined } });
      if (r.paymentUrl) window.location.assign(r.paymentUrl);
      else if (r.demo) setDemoOrder(r);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не получилось начать оплату');
    } finally {
      setBusy(false);
    }
  };
  const confirmDemo = async () => {
    if (!demoOrder) return;
    setBusy(true);
    try {
      const r = await api<{ user: AccountUser }>(`/api/billing/demo/${demoOrder.orderId}/confirm`, { method: 'POST', body: {} });
      useAccount.getState().setUser(r.user);
      navigate(`/pay?order=${demoOrder.orderId}`, { replace: true });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не получилось');
    } finally {
      setBusy(false);
    }
  };

  if (demoOrder) {
    return (
      <div className="space-y-3">
        <Summary name={name} label={price.label} hint={price.hint} />
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">Демо-режим: платёжные ключи ещё не подключены, деньги не списываются. Так будет выглядеть успешная оплата.</p>
        <Button size="lg" className="w-full" disabled={busy} onClick={confirmDemo}>Подтвердить демо-оплату</Button>
        {err ? <p role="alert" className="text-sm text-destructive">{err}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {plan === 'pro' ? (
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Период оплаты">
          {PRO_PRICES.map((p) => (
            <button key={p.period} type="button" role="radio" aria-checked={period === p.period} onClick={() => setPeriod(p.period)}
              className={cn('min-h-12 rounded-md px-1 text-[13px] leading-tight', period === p.period ? 'bg-card font-semibold shadow-sm' : 'text-muted-foreground')}>
              {p.period === 'year' ? 'Год' : p.period === 'month' ? 'Месяц' : 'Навсегда'}
              <span className="block text-[12px] font-normal">{p.rub.toLocaleString('ru-RU')} ₽</span>
            </button>
          ))}
        </div>
      ) : null}
      <Summary name={name} label={price.label} hint={price.hint} />
      {methods && methods.sbp && methods.card ? (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Способ оплаты">
          {(['sbp', 'card'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => setMethod(m)}
              className={cn('h-11 rounded-md text-sm', method === m ? 'bg-card font-semibold shadow-sm' : 'text-muted-foreground')}>
              {m === 'sbp' ? 'СБП' : 'Картой'}
            </button>
          ))}
        </div>
      ) : null}
      {methods && !methods.demo ? (
        <div className="space-y-1">
          <Label htmlFor="pay-email">E-mail для чека</Label>
          <Input id="pay-email" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      ) : null}
      {err ? <p role="alert" className="text-sm text-destructive">{err}</p> : null}
      <Button size="lg" className="w-full" disabled={busy || !methods} onClick={start}>
        {busy ? 'Секунду…' : `Оплатить ${price.rub.toLocaleString('ru-RU')} ₽${methods?.sbp && method === 'sbp' ? ' через СБП' : methods?.demo ? '' : ' картой'}`}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {period === 'lifetime' ? 'Один платёж, без продлений.' : 'Без автосписаний: продление — только когда сами оплатите.'} Данные сохраняются при любом тарифе. <Link to="/oferta" className="underline">Оферта</Link>
      </p>
    </div>
  );
}

function Summary({ name, label, hint }: { name: string; label: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-lg font-semibold">{name}</p>
      <p className="text-muted-foreground">{label}{hint ? ` · ${hint}` : ''}</p>
    </div>
  );
}

function PayResult({ orderId, failed }: { orderId: string; failed: boolean }) {
  const [st, setSt] = useState<StateRes['status'] | 'error'>('pending');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let tries = 0;
    const poll = async () => {
      try {
        const r = await api<StateRes>(`/api/billing/state/${encodeURIComponent(orderId)}`);
        if (!alive) return;
        if (r.user) useAccount.getState().setUser(r.user);
        setSt(r.status);
        if (r.status === 'paid') track('pay_success', orderId);
        if (r.status !== 'pending') return;
      } catch (e) {
        if (!alive) return;
        setMsg(e instanceof Error ? e.message : null);
      }
      // СБП подтверждается за секунды, но банк может задержать уведомление — ждём до ~3 минут
      if (++tries < 60) window.setTimeout(poll, 3000);
      else if (alive) setSt('error');
    };
    void poll();
    return () => { alive = false; };
  }, [orderId]);

  if (st === 'paid') {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-primary" />
        <p className="text-xl font-semibold">Оплата прошла</p>
        <p className="text-muted-foreground">PRO включён. Чек придёт на почту.</p>
        <Link to="/home" className="inline-flex h-12 items-center rounded-lg bg-primary px-5 font-semibold text-primary-foreground">К расчётам</Link>
      </div>
    );
  }
  if (st === 'canceled' || failed) {
    return (
      <div className="space-y-3">
        <p className="text-lg font-semibold">Оплата не прошла</p>
        <p className="text-muted-foreground">Деньги не списаны. Попробуйте ещё раз или другим способом.</p>
        <Link to="/pay" className="inline-flex h-12 items-center rounded-lg bg-primary px-5 font-semibold text-primary-foreground">Попробовать снова</Link>
      </div>
    );
  }
  if (st === 'error') {
    return (
      <div className="space-y-3">
        <p className="text-lg font-semibold">Банк ещё не подтвердил оплату</p>
        <p className="text-muted-foreground">Если деньги списались — PRO включится автоматически, как только банк пришлёт подтверждение. Вопросы: <a className="underline" href={`mailto:${SELLER.email}`}>{SELLER.email}</a></p>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-center">
      <Loader2 className="mx-auto h-10 w-10 animate-spin text-muted-foreground" />
      <p className="text-lg font-semibold">Проверяем оплату…</p>
      <p className="text-sm text-muted-foreground">{msg ?? 'Обычно это занимает несколько секунд.'}</p>
    </div>
  );
}
