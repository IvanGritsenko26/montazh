import { Link, useSearchParams } from 'react-router-dom';
import { PRO_PRICES, BRIGADA_PRICES } from '@montazh/shared';
import { TopBar } from '@/components/layout/AppShell';

/** Оплата. Подключение к банку — этап 4 (сервер); без ключей работает демо-режим. */
export function PayScreen() {
  const [q] = useSearchParams();
  const plan = q.get('plan') === 'brigada' ? 'brigada' : 'pro';
  const period = q.get('period') ?? 'year';
  const price = plan === 'brigada' ? BRIGADA_PRICES[0]! : PRO_PRICES.find((p) => p.period === period) ?? PRO_PRICES[0]!;
  return (
    <div className="max-w-md space-y-4">
      <TopBar title="Оплата" back />
      <p className="text-lg">{plan === 'brigada' ? '«Бригада»' : 'PRO'} — {price.label}</p>
      <p className="text-muted-foreground">Оплата по СБП подключается вместе с сервером. Пока можно пользоваться пробным периодом — ничего не спишется.</p>
      <Link to="/home" className="inline-flex h-12 items-center rounded-lg bg-primary px-5 font-semibold text-primary-foreground">Вернуться к расчётам</Link>
    </div>
  );
}
