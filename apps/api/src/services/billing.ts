/** Оплата тарифов: создание заказа, идемпотентное подтверждение, продление подписки. */
import { randomBytes } from 'node:crypto';
import { BRIGADA_PRICES, PRO_PRICES, type BillingPeriod } from '@montazh/shared';
import type { Db } from '../db.js';

export type PaidPlan = 'pro' | 'brigada';
const DAY = 24 * 3600 * 1000;

export function priceOf(plan: PaidPlan, period: BillingPeriod): number | null {
  if (plan === 'pro') return PRO_PRICES.find((p) => p.period === period)?.rub ?? null;
  return period === 'year' ? BRIGADA_PRICES[0]!.rub : null;
}

export function describe(plan: PaidPlan, period: BillingPeriod): string {
  const name = plan === 'pro' ? 'PRO' : '«Бригада»';
  const p = period === 'month' ? 'на 1 месяц' : period === 'year' ? 'на 1 год' : 'навсегда';
  return `Доступ к тарифу ${name} сервиса «Монтаж» ${p}`;
}

export function newOrderId(): string {
  return 'm' + Date.now().toString(36) + randomBytes(4).toString('hex');
}

/**
 * Подтверждение оплаты. Повторный вебхук или опрос не продлевает подписку второй раз:
 * статус меняется на paid атомарно, продление выполняет только тот, кто сменил статус.
 */
export async function confirmPayment(db: Db, orderId: string, providerPaymentId?: string): Promise<boolean> {
  const claimed = await db.query<{ user_id: string; plan: PaidPlan; period: BillingPeriod }>(
    `UPDATE payments SET status = 'paid', paid_at = now(), provider_payment_id = COALESCE($2, provider_payment_id)
     WHERE order_id = $1 AND status <> 'paid' RETURNING user_id, plan, period`,
    [orderId, providerPaymentId ?? null],
  );
  const row = claimed.rows[0];
  if (!row) return false;
  const u = (await db.query<{ plan: string; plan_until: Date | null; plan_lifetime: boolean }>(
    'SELECT plan, plan_until, plan_lifetime FROM users WHERE id = $1', [row.user_id],
  )).rows[0];
  if (row.period === 'lifetime') {
    await db.query('UPDATE users SET plan = $2, plan_lifetime = true, plan_until = NULL WHERE id = $1', [row.user_id, row.plan]);
    return true;
  }
  const now = Date.now();
  const current = u?.plan_until ? new Date(u.plan_until).getTime() : 0;
  const base = current > now ? current : now;
  const until = new Date(base + (row.period === 'month' ? 30 : 365) * DAY);
  // Пожизненный PRO не понижаем; «Бригада» поверх PRO — повышаем
  const plan = u?.plan_lifetime && row.plan === 'pro' ? u.plan : row.plan;
  await db.query('UPDATE users SET plan = $2, plan_until = $3 WHERE id = $1', [row.user_id, plan, until]);
  return true;
}

export async function setPaymentStatus(db: Db, orderId: string, status: 'pending' | 'paid' | 'canceled', providerPaymentId?: string): Promise<void> {
  if (status === 'paid') await confirmPayment(db, orderId, providerPaymentId);
  else if (status === 'canceled') await db.query(`UPDATE payments SET status = 'canceled' WHERE order_id = $1 AND status = 'pending'`, [orderId]);
}

export interface PlanView { plan: 'free' | PaidPlan; until: string | null; lifetime: boolean }

export function planView(u: { plan: string; plan_until: Date | string | null; plan_lifetime: boolean }): PlanView {
  const until = u.plan_until ? new Date(u.plan_until) : null;
  const active = u.plan_lifetime || (until !== null && until.getTime() > Date.now());
  return { plan: active ? (u.plan as PaidPlan) : 'free', until: until ? until.toISOString() : null, lifetime: u.plan_lifetime };
}
