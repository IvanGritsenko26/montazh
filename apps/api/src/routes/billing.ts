/**
 * Оплата тарифов. Порядок обработки уведомления Т-Банка перенесён из рабочего
 * вебхука (reference/payments/tbank-notify.route.ts) и не меняется:
 * подпись → платёж наш → сумма совпадает → идемпотентное подтверждение → ровно "OK".
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { TRIAL_DAYS } from '@montazh/shared';
import { confirmPayment, describe, newOrderId, priceOf, setPaymentStatus, type PaidPlan } from '../services/billing.js';
import { calcToken, mapTBankStatus, tbankGetState, tbankInit, tokenEquals } from '../services/tbank.js';
import { mapYooStatus, yooCreate, yooStatus } from '../services/yookassa.js';
import { userView } from './auth.js';

const InitBody = z.object({
  plan: z.enum(['pro', 'brigada']),
  period: z.enum(['month', 'year', 'lifetime']),
  method: z.enum(['sbp', 'card']).default('sbp'),
  email: z.string().trim().toLowerCase().email().max(200).optional(),
});

interface PaymentRow {
  order_id: string; user_id: string; provider: string; plan: PaidPlan; period: string;
  amount_rub: number; status: string; provider_payment_id: string | null; payment_url: string | null; demo: boolean;
}

export async function billingRoutes(app: FastifyInstance) {
  const { db, cfg } = app;
  const auth = { preHandler: app.requireUser };

  /** Какие способы оплаты включены — экран оплаты показывает только их */
  app.get('/api/billing/methods', async () => ({
    sbp: !!cfg.tbank, card: !!cfg.yookassa || !!cfg.tbank, demo: !cfg.tbank && !cfg.yookassa && cfg.demoPayments,
  }));

  /** Пробный период на сервере: один раз на аккаунт, PRO 7 дней */
  app.post('/api/billing/trial', auth, async (req, reply) => {
    const r = await db.query<{ id: string }>(
      `UPDATE users SET trial_used = true, plan = 'pro', plan_until = now() + ($2 || ' days')::interval
       WHERE id = $1 AND trial_used = false AND plan_lifetime = false AND (plan_until IS NULL OR plan_until < now())
       RETURNING id`,
      [req.user.sub, String(TRIAL_DAYS.pro)],
    );
    if (!r.rows[0]) return reply.code(409).send({ error: 'Пробный период уже использован' });
    return { user: await loadUser(req.user.sub) };
  });

  app.post('/api/billing/init', auth, async (req, reply) => {
    const p = InitBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Неверный тариф' });
    const { plan, period, method } = p.data;
    const amount = priceOf(plan, period);
    if (amount == null) return reply.code(400).send({ error: 'Такого варианта оплаты нет' });

    const u = (await db.query<{ email: string | null }>('SELECT email FROM users WHERE id = $1', [req.user.sub])).rows[0];
    const email = p.data.email || u?.email || '';
    const description = describe(plan, period);
    const orderId = newOrderId();
    const useTbank = !!cfg.tbank && (method === 'sbp' || !cfg.yookassa);
    const useYoo = !useTbank && !!cfg.yookassa;
    const demo = !useTbank && !useYoo;
    if (demo && !cfg.demoPayments) return reply.code(503).send({ error: 'Оплата временно недоступна. Напишите в поддержку.' });
    if (!demo && !email) return reply.code(400).send({ error: 'Укажите e-mail — на него придёт чек' });

    await db.query(
      `INSERT INTO payments (order_id, user_id, provider, plan, period, amount_rub, demo) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [orderId, req.user.sub, useTbank ? 'tbank' : useYoo ? 'yookassa' : 'demo', plan, period, amount, demo],
    );
    if (demo) return { orderId, amount, demo: true, paymentUrl: null };

    const back = `${cfg.siteUrl}/pay?order=${orderId}`;
    try {
      const res = useTbank
        ? await tbankInit(cfg.tbank!, {
            orderId, amountRub: amount, description, email, sbp: method === 'sbp',
            notificationUrl: `${cfg.siteUrl}/api/billing/tbank/notify`, successUrl: back, failUrl: `${back}&fail=1`,
          })
        : await yooCreate(cfg.yookassa!, { orderId, amountRub: amount, description, email, returnUrl: back });
      await db.query('UPDATE payments SET provider_payment_id = $2, payment_url = $3 WHERE order_id = $1', [orderId, res.paymentId, res.paymentUrl]);
      return { orderId, amount, demo: false, paymentUrl: res.paymentUrl };
    } catch (e) {
      await db.query(`UPDATE payments SET status = 'canceled' WHERE order_id = $1`, [orderId]);
      req.log.error(e, 'billing init failed');
      return reply.code(502).send({ error: e instanceof Error ? e.message : 'Платёжная система недоступна' });
    }
  });

  /** Опрос статуса с экрана оплаты; в боевом режиме сверяется с платёжной системой */
  app.get<{ Params: { orderId: string } }>('/api/billing/state/:orderId', auth, async (req, reply) => {
    const pay = (await db.query<PaymentRow>('SELECT * FROM payments WHERE order_id = $1 AND user_id = $2', [req.params.orderId, req.user.sub])).rows[0];
    if (!pay) return reply.code(404).send({ error: 'Платёж не найден' });
    if (pay.status === 'pending' && !pay.demo && pay.provider_payment_id) {
      try {
        const status = pay.provider === 'tbank' && cfg.tbank
          ? mapTBankStatus(await tbankGetState(cfg.tbank, pay.provider_payment_id))
          : pay.provider === 'yookassa' && cfg.yookassa
            ? mapYooStatus((await yooStatus(cfg.yookassa, pay.provider_payment_id)).status)
            : 'pending';
        await setPaymentStatus(db, pay.order_id, status);
        pay.status = status === 'pending' ? pay.status : status;
      } catch (e) {
        req.log.warn(e, 'provider state unavailable');
      }
    }
    return { status: pay.status, demo: pay.demo, paymentUrl: pay.payment_url, user: await loadUser(req.user.sub) };
  });

  /** Демо-оплата: только когда ключей нет и демо разрешено (не в бою) */
  app.post<{ Params: { orderId: string } }>('/api/billing/demo/:orderId/confirm', auth, async (req, reply) => {
    if (!cfg.demoPayments) return reply.code(404).send({ error: 'Не найдено' });
    const pay = (await db.query<PaymentRow>('SELECT * FROM payments WHERE order_id = $1 AND user_id = $2 AND demo = true', [req.params.orderId, req.user.sub])).rows[0];
    if (!pay) return reply.code(404).send({ error: 'Платёж не найден' });
    await confirmPayment(db, pay.order_id);
    return { status: 'paid', user: await loadUser(req.user.sub) };
  });

  app.post('/api/billing/tbank/notify', async (req, reply) => {
    const payload = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const token = typeof payload.Token === 'string' ? payload.Token : '';
    const bad = () => reply.code(400).type('text/plain').send('BAD_REQUEST');
    if (!token || !cfg.tbank) return bad();
    if (String(payload.TerminalKey ?? '') !== cfg.tbank.terminalKey || !tokenEquals(calcToken(payload, cfg.tbank.password), token)) {
      req.log.error('[tbank/notify] подпись не совпала — уведомление отклонено');
      return bad();
    }
    const paymentId = String(payload.PaymentId ?? '');
    const status = String(payload.Status ?? '');
    const success = payload.Success === true || payload.Success === 'true';
    const amountIn = Number(payload.Amount ?? NaN);
    const pay = (await db.query<PaymentRow>(
      `SELECT * FROM payments WHERE provider = 'tbank' AND (provider_payment_id = $1 OR order_id = $2) LIMIT 1`,
      [paymentId, String(payload.OrderId ?? '')],
    )).rows[0];
    if (pay) {
      const mismatch = Number.isFinite(amountIn) && amountIn !== Math.round(pay.amount_rub * 100);
      if (success && status === 'CONFIRMED') {
        if (mismatch && pay.status !== 'paid') req.log.error(`[tbank/notify] несовпадение суммы order=${pay.order_id} — подписка не применена`);
        else await confirmPayment(db, pay.order_id, paymentId || undefined);
      } else if (status === 'REJECTED' || status === 'CANCELED' || status === 'DEADLINE_EXPIRED') {
        await setPaymentStatus(db, pay.order_id, 'canceled');
      }
    }
    return reply.code(200).type('text/plain').send('OK');
  });

  /** ЮKassa: телу уведомления не верим — статус перепроверяем запросом к API */
  app.post('/api/billing/yookassa/notify', async (req, reply) => {
    const id = (req.body as { object?: { id?: unknown } } | null)?.object?.id;
    if (!cfg.yookassa || typeof id !== 'string' || id.length > 100) return reply.code(200).send({ ok: true });
    const pay = (await db.query<PaymentRow>(`SELECT * FROM payments WHERE provider = 'yookassa' AND provider_payment_id = $1`, [id])).rows[0];
    if (!pay) return reply.code(200).send({ ok: true });
    try {
      const st = await yooStatus(cfg.yookassa, id);
      if (st.orderId === pay.order_id) await setPaymentStatus(db, pay.order_id, mapYooStatus(st.status), id);
    } catch (e) {
      req.log.warn(e, 'yookassa recheck failed');
      return reply.code(500).send({ ok: false });
    }
    return reply.code(200).send({ ok: true });
  });

  async function loadUser(id: string) {
    const r = await db.query<Parameters<typeof userView>[0]>(
      'SELECT id, email, name, plan, plan_until, plan_lifetime, trial_used FROM users WHERE id = $1', [id],
    );
    return r.rows[0] ? userView(r.rows[0]) : null;
  }
}
