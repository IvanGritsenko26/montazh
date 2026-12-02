/**
 * Пейволл — нижняя шторка (ЛЕНДИНГ-И-ОФОРМЛЕНИЕ.md, раздел 5). Открывается только по тапу
 * на платную функцию, никогда сама. Кнопка видна без прокрутки на 375×667 и 360×640.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { PLAN_FEATURES, PRO_PRICES, TRIAL_DAYS, type BillingPeriod } from '@montazh/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { track } from '@/lib/track';
import { usePlanStore } from '@/stores/plan';
import { PAYWALL_TITLE, usePaywall } from './paywall';
import { platform } from '@/features/platform/platform';

export function PaywallSheet() {
  const { open, trigger, context, onUnlock, close } = usePaywall();
  const { trialUsed, startTrial } = usePlanStore();
  const [period, setPeriod] = useState<BillingPeriod>('year');
  const navigate = useNavigate();
  if (!open) return null;
  const p = platform();
  const payLabel = p === 'telegram' ? 'Оплатить звёздами Telegram' : p === 'max' ? 'Оплатить на сайте по СБП' : 'Оплатить через СБП';
  const brigada = trigger === 'brigada';
  const plan = brigada ? 'brigada' : 'pro';
  const benefits = brigada ? PLAN_FEATURES.brigada.slice(1, 4) : [PLAN_FEATURES.pro[0]!, PLAN_FEATURES.pro[2]!, PLAN_FEATURES.pro[1]!];
  const price = PRO_PRICES.find((p) => p.period === period)!;

  const trial = () => {
    track('paywall_cta', 'trial');
    if (startTrial(plan)) {
      const next = onUnlock;
      close();
      next?.();
    }
  };
  const pay = (method: 'sbp' | 'card' = 'sbp') => {
    track('paywall_cta', `pay_${period}_${method}`);
    close();
    navigate(`/pay?plan=${plan}&period=${period}&method=${method}`);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Тариф PRO" onClick={(e) => e.stopPropagation()}
        className="max-h-[100dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-card px-4 pb-4 pt-3 shadow-2xl sm:rounded-2xl">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-border" aria-hidden />
        <div className="flex items-start gap-2">
          <h2 className="flex-1 font-display text-[22px] font-semibold leading-tight">{PAYWALL_TITLE[trigger]}</h2>
          <button type="button" aria-label="Закрыть" onClick={close} className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        {context ? <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm font-medium">{context}</p> : null}
        <ul className="mt-3 space-y-1.5">
          {benefits.map((b) => <li key={b} className="flex items-center gap-2 text-[15px]"><Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2.5} />{b}</li>)}
        </ul>
        {!brigada ? (
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Период оплаты">
            {PRO_PRICES.map((p) => (
              <button key={p.period} type="button" role="radio" aria-checked={period === p.period} onClick={() => setPeriod(p.period)}
                className={cn('min-h-12 rounded-md px-1 text-[13px] leading-tight', period === p.period ? 'bg-card font-semibold shadow-sm' : 'text-muted-foreground')}>
                {p.period === 'year' ? 'Год' : p.period === 'month' ? 'Месяц' : 'Навсегда'}
                <span className="block text-[12px] font-normal">{p.rub.toLocaleString('ru-RU')} ₽</span>
              </button>
            ))}
          </div>
        ) : null}
        <p className="mt-2 text-center text-sm text-muted-foreground">{brigada ? '9 900 ₽ в год до 5 человек' : `${price.label}${price.hint ? `, ${price.hint}` : ''}`}</p>
        {!trialUsed ? (
          <>
            <Button size="lg" className="mt-2 w-full" onClick={trial}>Попробовать {TRIAL_DAYS[plan]} {brigada ? 'дней' : 'дней'} бесплатно</Button>
            <p className="mt-1 text-center text-xs text-muted-foreground">Без карты. Через {TRIAL_DAYS[plan]} {brigada ? 'дней' : 'дней'} останется бесплатная версия, ничего не спишется.</p>
            <button type="button" onClick={() => pay()} className="mt-1 h-10 w-full text-sm font-medium underline-offset-2 hover:underline">{p === 'telegram' ? 'Сразу оплатить звёздами' : p === 'max' ? 'Сразу оплатить на сайте' : 'Сразу оплатить через СБП'}</button>
          </>
        ) : (
          <>
            <Button size="lg" className="mt-2 w-full" onClick={() => pay()}>{payLabel}</Button>
            {p === 'pwa' ? <button type="button" onClick={() => pay('card')} className="mt-1 h-10 w-full text-sm text-muted-foreground underline-offset-2 hover:underline">Картой</button> : null}
          </>
        )}
        <button type="button" onClick={() => { track('paywall_cta', 'later'); close(); }} className="h-11 w-full text-sm text-muted-foreground">Не сейчас, оставить бесплатную версию</button>
        <p className="text-center text-[11px] text-muted-foreground">
          Без автосписаний · <Link to="/oferta" onClick={close} className="underline">Оферта</Link>{p === 'pwa' ? ' · Оплата по СБП или картой' : ''}
        </p>
      </div>
    </div>
  );
}
