/**
 * Telegram и MAX: вход в мини-аппе по initData (без форм), привязка к аккаунту с e-mail
 * одноразовым кодом, переход из мини-аппа на сайт уже вошедшим (для оплаты из MAX),
 * оплата Telegram Stars и вебхук бота (/start, /paysupport, успешная оплата).
 */
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { confirmPayment, describe, newOrderId, priceOf } from '../services/billing.js';
import { verifyInitData } from '../services/initData.js';
import { loadUser, setSession } from './auth.js';

const CODE_TTL_MIN = 10;

export async function platformRoutes(app: FastifyInstance) {
  const { db, cfg } = app;
  const auth = { preHandler: app.requireUser };
  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  for (const platform of ['telegram', 'max'] as const) {
    app.post(`/api/auth/${platform}`, strict, async (req, reply) => {
      const token = platform === 'telegram' ? cfg.telegramBotToken : cfg.maxBotToken;
      const raw = (req.body as { initData?: unknown } | null)?.initData;
      const v = typeof raw === 'string' ? verifyInitData(raw, token) : null;
      if (!v) return reply.code(401).send({ error: 'Не удалось подтвердить вход' });
      const col = platform === 'telegram' ? 'tg_id' : 'max_id';
      let id = (await db.query<{ id: string }>(`SELECT id FROM users WHERE ${col} = $1`, [v.user.id])).rows[0]?.id;
      if (!id) {
        id = randomUUID();
        const source = v.startParam ? `${platform}:${v.startParam}`.slice(0, 80) : platform;
        await db.query(`INSERT INTO users (id, ${col}, name, first_source) VALUES ($1, $2, $3, $4)`, [id, v.user.id, v.user.firstName, source]);
      }
      const session = await setSession(app, reply, id);
      return { user: await loadUser(app, id), token: session };
    });
  }

  /** Код для привязки: получить на сайте (или в мини-аппе), ввести на другой платформе */
  app.post('/api/auth/link-code', auth, async (req) => {
    const code = String(randomInt(100000, 1000000));
    await db.query(`DELETE FROM auth_codes WHERE (user_id = $1 AND kind = 'link') OR expires_at < now()`, [req.user.sub]);
    await db.query(
      `INSERT INTO auth_codes (code, user_id, kind, expires_at) VALUES ($1, $2, 'link', now() + interval '${CODE_TTL_MIN} minutes')
       ON CONFLICT (code) DO NOTHING`, [code, req.user.sub],
    );
    return { code, minutes: CODE_TTL_MIN };
  });

  /**
   * Ввод кода: аккаунт, где код получен, становится общим. Telegram/MAX текущей
   * сессии переносятся к нему, сессия переключается. Оплата остаётся у владельца кода.
   */
  app.post('/api/auth/link', { ...auth, ...strict }, async (req, reply) => {
    const code = String((req.body as { code?: unknown } | null)?.code ?? '').replace(/\D/g, '');
    const row = (await db.query<{ user_id: string }>(
      `DELETE FROM auth_codes WHERE code = $1 AND kind = 'link' AND expires_at > now() RETURNING user_id`, [code],
    )).rows[0];
    if (!row) return reply.code(400).send({ error: 'Код неверный или устарел — получите новый' });
    const target = row.user_id;
    const me = req.user.sub;
    if (target !== me) {
      const cur = (await db.query<{ tg_id: string | null; max_id: string | null; email: string | null }>(
        'SELECT tg_id, max_id, email FROM users WHERE id = $1', [me],
      )).rows[0];
      const tgt = (await db.query<{ tg_id: string | null; max_id: string | null; email: string | null }>(
        'SELECT tg_id, max_id, email FROM users WHERE id = $1', [target],
      )).rows[0];
      if (!cur || !tgt) return reply.code(400).send({ error: 'Аккаунт не найден' });
      if ((cur.email && tgt.email) || (cur.tg_id && tgt.tg_id) || (cur.max_id && tgt.max_id)) {
        return reply.code(409).send({ error: 'Эти аккаунты уже привязаны к другим. Напишите в поддержку.' });
      }
      // Оплаченное в мини-аппе (Stars) не теряется: срок и «навсегда» переходят к общему аккаунту
      await db.query(
        `UPDATE users t SET
           plan_lifetime = t.plan_lifetime OR c.plan_lifetime,
           plan_until = GREATEST(t.plan_until, c.plan_until),
           plan = CASE WHEN (c.plan_lifetime OR COALESCE(c.plan_until > now(), false)) AND NOT (t.plan_lifetime OR COALESCE(t.plan_until > now(), false))
                       THEN c.plan ELSE t.plan END,
           trial_used = t.trial_used OR c.trial_used
         FROM users c WHERE t.id = $1 AND c.id = $2`, [target, me],
      );
      await db.query('UPDATE payments SET user_id = $1 WHERE user_id = $2', [target, me]);
      await db.query('UPDATE users SET tg_id = NULL, max_id = NULL WHERE id = $1', [me]);
      await db.query(
        `UPDATE users SET tg_id = COALESCE(tg_id, $2), max_id = COALESCE(max_id, $3) WHERE id = $1`,
        [target, cur.tg_id, cur.max_id],
      );
    }
    const token = await setSession(app, reply, target);
    return { user: await loadUser(app, target), token };
  });

  /** Мини-апп MAX → сайт: одноразовый токен, чтобы на сайте сразу быть в своём аккаунте */
  app.post('/api/auth/handoff', auth, async (req) => {
    const token = randomBytes(24).toString('hex');
    await db.query(
      `INSERT INTO auth_codes (code, user_id, kind, expires_at) VALUES ($1, $2, 'handoff', now() + interval '${CODE_TTL_MIN} minutes')`,
      [token, req.user.sub],
    );
    return { token };
  });

  app.post('/api/auth/handoff/redeem', strict, async (req, reply) => {
    const token = String((req.body as { token?: unknown } | null)?.token ?? '');
    const row = (await db.query<{ user_id: string }>(
      `DELETE FROM auth_codes WHERE code = $1 AND kind = 'handoff' AND expires_at > now() RETURNING user_id`, [token],
    )).rows[0];
    if (!row) return reply.code(400).send({ error: 'Ссылка устарела — откройте оплату из приложения ещё раз' });
    await setSession(app, reply, row.user_id);
    return { user: await loadUser(app, row.user_id) };
  });

  // ---------- Telegram Stars ----------
  const bot = async <T>(method: string, body: unknown): Promise<T> => {
    const res = await fetch(`https://api.telegram.org/bot${cfg.telegramBotToken}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!data.ok) throw new Error(data.description || `Telegram: ${method} не выполнен`);
    return data.result as T;
  };

  app.post('/api/billing/stars/init', auth, async (req, reply) => {
    const period = z.enum(['month', 'year', 'lifetime']).safeParse((req.body as { period?: unknown } | null)?.period);
    if (!period.success) return reply.code(400).send({ error: 'Неверный период' });
    if (!cfg.telegramBotToken || !cfg.starsPrices) return reply.code(503).send({ error: 'Оплата в Telegram скоро появится' });
    const stars = cfg.starsPrices[period.data];
    const orderId = newOrderId();
    await db.query(
      `INSERT INTO payments (order_id, user_id, provider, plan, period, amount_rub) VALUES ($1, $2, 'stars', 'pro', $3, $4)`,
      [orderId, req.user.sub, period.data, priceOf('pro', period.data) ?? 0],
    );
    try {
      const link = await bot<string>('createInvoiceLink', {
        title: 'Монтаж PRO', description: describe('pro', period.data), payload: orderId, currency: 'XTR',
        prices: [{ label: 'PRO', amount: stars }],
      });
      await db.query('UPDATE payments SET payment_url = $2 WHERE order_id = $1', [orderId, link]);
      return { orderId, invoiceLink: link, stars };
    } catch (e) {
      await db.query(`UPDATE payments SET status = 'canceled' WHERE order_id = $1`, [orderId]);
      req.log.error(e, 'stars invoice failed');
      return reply.code(502).send({ error: 'Telegram не создал счёт, попробуйте позже' });
    }
  });

  /** Вебхук бота. Telegram подписывает запросы секретом из setWebhook(secret_token). */
  app.post('/api/telegram/webhook', async (req, reply) => {
    if (!cfg.telegramBotToken || !cfg.telegramWebhookSecret || req.headers['x-telegram-bot-api-secret-token'] !== cfg.telegramWebhookSecret) {
      return reply.code(401).send({ ok: false });
    }
    const u = req.body as {
      pre_checkout_query?: { id: string; invoice_payload: string; currency: string; total_amount: number };
      message?: { chat: { id: number }; text?: string; successful_payment?: { invoice_payload: string; currency: string; total_amount: number; telegram_payment_charge_id: string } };
    };
    try {
      if (u.pre_checkout_query) {
        const q = u.pre_checkout_query;
        const ok = await starsOrderValid(q.invoice_payload, q.currency, q.total_amount);
        await bot('answerPreCheckoutQuery', ok ? { pre_checkout_query_id: q.id, ok: true } : { pre_checkout_query_id: q.id, ok: false, error_message: 'Счёт устарел, откройте оплату заново' });
      } else if (u.message?.successful_payment) {
        const p = u.message.successful_payment;
        if (await starsOrderValid(p.invoice_payload, p.currency, p.total_amount)) {
          await confirmPayment(db, p.invoice_payload, p.telegram_payment_charge_id);
          await bot('sendMessage', { chat_id: u.message.chat.id, text: 'Оплата прошла, PRO включён. Спасибо!' });
        } else req.log.error(`[stars] платёж не сошёлся: ${p.invoice_payload}`);
      } else if (u.message?.text) {
        const chat = u.message.chat.id;
        const cmd = u.message.text.split(/[\s@]/)[0];
        if (cmd === '/paysupport') {
          await bot('sendMessage', { chat_id: chat, text: `Вопросы по оплате и возвратам: ${cfg.supportEmail || 'напишите в этот чат'}. Ответим в течение рабочего дня.` });
        } else if (cmd === '/start' || cmd === '/app') {
          await bot('sendMessage', {
            chat_id: chat,
            text: 'Монтаж — сечение кабеля, автомат, УЗО, щит и справочник ПУЭ. Бесплатно и без сети.',
            reply_markup: { inline_keyboard: [[{ text: 'Открыть Монтаж', web_app: { url: `${cfg.siteUrl}/home?src=telegram` } }]] },
          });
        }
      }
    } catch (e) {
      req.log.error(e, 'telegram webhook');
    }
    return { ok: true };
  });

  async function starsOrderValid(orderId: string, currency: string, amount: number): Promise<boolean> {
    if (currency !== 'XTR' || !cfg.starsPrices) return false;
    const p = (await db.query<{ period: 'month' | 'year' | 'lifetime'; status: string }>(
      `SELECT period, status FROM payments WHERE order_id = $1 AND provider = 'stars'`, [orderId],
    )).rows[0];
    return !!p && p.status !== 'canceled' && cfg.starsPrices[p.period] === amount;
  }
}
