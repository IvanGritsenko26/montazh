import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../src/config.js';
import { migrate, type Db } from '../src/db.js';
import { buildApp } from '../src/server.js';
import { calcToken } from '../src/services/tbank.js';
import { signInitData, verifyInitData } from '../src/services/initData.js';

const TBANK = { terminalKey: 'TestTerminal', password: 'pw', taxation: 'usn_income', ffdVersion: '1.2', apiUrl: 'https://tbank.test' };

function config(over: Partial<Config> = {}): Config {
  return {
    port: 0, databaseUrl: '', jwtSecret: 'test-secret', siteUrl: 'https://montazh.test', cookieSecure: false,
    tbank: null, yookassa: null, telegramBotToken: '', maxBotToken: '', demoPayments: true,
    telegramWebhookSecret: '', starsPrices: null, supportEmail: 'help@montazh.test', ...over,
  };
}

async function pgliteDb(): Promise<Db> {
  const pg = new PGlite();
  const db: Db = {
    query: async (sql, params) => ({ rows: (await pg.query(sql, params as unknown[])).rows as never[] }),
    close: () => pg.close(),
  };
  await migrate(db);
  return db;
}

async function register(app: FastifyInstance, email: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password: 'secret-123' } });
  expect(r.statusCode).toBe(200);
  const raw = r.headers['set-cookie'];
  const cookie = String(Array.isArray(raw) ? raw[0] : raw).split(';')[0]!;
  return { cookie, user: r.json().user };
}

describe('вход и план', () => {
  let db: Db; let app: FastifyInstance;
  beforeAll(async () => { db = await pgliteDb(); app = await buildApp(db, config()); });
  afterAll(async () => { await app.close(); await db.close(); });

  it('регистрация, /api/me, повторный e-mail, неверный пароль', async () => {
    const { cookie, user } = await register(app, 'Ivan@Example.ru');
    expect(user.email).toBe('ivan@example.ru');
    expect(user.plan).toBe('free');
    const me = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } });
    expect(me.json().user.id).toBe(user.id);
    expect((await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'ivan@example.ru', password: 'secret-123' } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'ivan@example.ru', password: 'wrong-pass' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'ivan@example.ru', password: 'secret-123' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/me' })).statusCode).toBe(401);
  });

  it('пробный период выдаётся один раз', async () => {
    const { cookie } = await register(app, 'trial@example.ru');
    const t1 = await app.inject({ method: 'POST', url: '/api/billing/trial', headers: { cookie } });
    expect(t1.json().user.plan).toBe('pro');
    const t2 = await app.inject({ method: 'POST', url: '/api/billing/trial', headers: { cookie } });
    expect(t2.statusCode).toBe(409);
  });

  it('демо-оплата: год PRO, повтор не продлевает второй раз', async () => {
    const { cookie } = await register(app, 'demo@example.ru');
    const init = await app.inject({ method: 'POST', url: '/api/billing/init', headers: { cookie }, payload: { plan: 'pro', period: 'year' } });
    expect(init.json()).toMatchObject({ demo: true, amount: 2490 });
    const url = `/api/billing/demo/${init.json().orderId}/confirm`;
    const u1 = (await app.inject({ method: 'POST', url, headers: { cookie } })).json().user;
    const u2 = (await app.inject({ method: 'POST', url, headers: { cookie } })).json().user;
    expect(u1.plan).toBe('pro');
    expect(u2.until).toBe(u1.until);
    const days = (new Date(u1.until).getTime() - Date.now()) / 86400000;
    expect(days).toBeGreaterThan(364);
    expect(days).toBeLessThan(366);
  });

  it('несуществующий вариант оплаты отклоняется', async () => {
    const { cookie } = await register(app, 'bad@example.ru');
    const r = await app.inject({ method: 'POST', url: '/api/billing/init', headers: { cookie }, payload: { plan: 'brigada', period: 'month' } });
    expect(r.statusCode).toBe(400);
  });
});

describe('Т-Банк: создание платежа и вебхук', () => {
  let db: Db; let app: FastifyInstance;
  const fetchMock = vi.fn();
  beforeAll(async () => {
    vi.stubGlobal('fetch', fetchMock);
    db = await pgliteDb();
    app = await buildApp(db, config({ tbank: TBANK, demoPayments: false }));
  });
  afterAll(async () => { vi.unstubAllGlobals(); await app.close(); await db.close(); });

  it('Init с чеком 54-ФЗ и QR, затем вебхук: подпись, сумма, идемпотентность', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ Success: true, PaymentId: 777, PaymentURL: 'https://qr.test/pay' })));
    const { cookie } = await register(app, 'buyer@example.ru');
    const init = await app.inject({ method: 'POST', url: '/api/billing/init', headers: { cookie }, payload: { plan: 'pro', period: 'month', method: 'sbp' } });
    expect(init.json()).toMatchObject({ demo: false, amount: 349, paymentUrl: 'https://qr.test/pay' });
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.Amount).toBe(34900);
    expect(sent.DATA.QR).toBe('true');
    expect(sent.Receipt).toMatchObject({ Taxation: 'usn_income', FfdVersion: '1.2', Email: 'buyer@example.ru' });
    expect(sent.Token).toBe(calcToken(sent, TBANK.password));
    const orderId = init.json().orderId;

    const note = (over: Record<string, unknown> = {}) => {
      const b: Record<string, unknown> = { TerminalKey: TBANK.terminalKey, OrderId: orderId, Success: true, Status: 'CONFIRMED', PaymentId: 777, Amount: 34900, ...over };
      b.Token = calcToken(b, TBANK.password);
      return b;
    };

    // Поддельная подпись → 400, подписка не применяется
    const fake = { ...note(), Token: 'f'.repeat(64) };
    expect((await app.inject({ method: 'POST', url: '/api/billing/tbank/notify', payload: fake })).statusCode).toBe(400);
    // Чужая сумма → "OK", но без продления
    const wrong = await app.inject({ method: 'POST', url: '/api/billing/tbank/notify', payload: note({ Amount: 100 }) });
    expect(wrong.body).toBe('OK');
    expect((await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } })).json().user.plan).toBe('free');

    // Настоящее уведомление (form-urlencoded тоже принимается) — дважды
    const form = new URLSearchParams(Object.entries(note()).map(([k, v]) => [k, String(v)] as [string, string])).toString();
    const ok1 = await app.inject({ method: 'POST', url: '/api/billing/tbank/notify', payload: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(ok1.body).toBe('OK');
    const until1 = (await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } })).json().user.until;
    const ok2 = await app.inject({ method: 'POST', url: '/api/billing/tbank/notify', payload: note() });
    expect(ok2.body).toBe('OK');
    const me = (await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } })).json().user;
    expect(me.plan).toBe('pro');
    expect(me.until).toBe(until1);

    // Демо-подтверждение в бою недоступно
    expect((await app.inject({ method: 'POST', url: `/api/billing/demo/${orderId}/confirm`, headers: { cookie } })).statusCode).toBe(404);
  });
});

describe('синхронизация', () => {
  let db: Db; let app: FastifyInstance;
  beforeAll(async () => { db = await pgliteDb(); app = await buildApp(db, config()); });
  afterAll(async () => { await app.close(); await db.close(); });

  it('бесплатному — 402, PRO — last-write-wins, удаление и курсор', async () => {
    const { cookie } = await register(app, 'sync@example.ru');
    const push = (changes: unknown[]) => app.inject({ method: 'POST', url: '/api/sync/push', headers: { cookie }, payload: { changes } });
    expect((await push([])).statusCode).toBe(402);
    await app.inject({ method: 'POST', url: '/api/billing/trial', headers: { cookie } });

    expect((await push([{ entity: 'boards', id: 'b1', data: { name: 'Кухня' }, updatedAt: 10 }])).json().applied).toBe(1);
    // Старая правка с другого устройства не затирает новую
    expect((await push([{ entity: 'boards', id: 'b1', data: { name: 'Старое' }, updatedAt: 5 }])).json().applied).toBe(0);
    await push([{ entity: 'estimates', id: 'e1', data: { title: 'Смета' }, updatedAt: 11 }]);

    const all = (await app.inject({ method: 'GET', url: '/api/sync/pull?since=0', headers: { cookie } })).json();
    expect(all.changes.map((c: { id: string }) => c.id)).toEqual(['b1', 'e1']);
    expect(all.changes[0].data.name).toBe('Кухня');

    await push([{ entity: 'boards', id: 'b1', deleted: true, updatedAt: 20 }]);
    const next = (await app.inject({ method: 'GET', url: `/api/sync/pull?since=${all.cursor}`, headers: { cookie } })).json();
    expect(next.changes).toEqual([{ entity: 'boards', id: 'b1', data: null, deleted: true, updatedAt: 20 }]);

    // Чужие данные не видны
    const other = await register(app, 'other@example.ru');
    await app.inject({ method: 'POST', url: '/api/billing/trial', headers: { cookie: other.cookie } });
    expect((await app.inject({ method: 'GET', url: '/api/sync/pull', headers: { cookie: other.cookie } })).json().changes).toEqual([]);
    // Неизвестная сущность отклоняется
    expect((await push([{ entity: 'users', id: 'x', data: {}, updatedAt: 1 }])).statusCode).toBe(400);
  });
});

describe('Telegram и MAX', () => {
  const TG = '123456:TEST-token';
  const MAX = 'max-bot-token';
  let db: Db; let app: FastifyInstance;
  const fetchMock = vi.fn();
  beforeAll(async () => {
    vi.stubGlobal('fetch', fetchMock);
    db = await pgliteDb();
    app = await buildApp(db, config({ telegramBotToken: TG, maxBotToken: MAX, telegramWebhookSecret: 'whsec', starsPrices: { month: 150, year: 1000, lifetime: 2000 } }));
  });
  afterAll(async () => { vi.unstubAllGlobals(); await app.close(); await db.close(); });

  const initData = (token: string, userId: number, over: Record<string, string> = {}) => {
    const pairs: Record<string, string> = {
      auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'q1',
      user: JSON.stringify({ id: userId, first_name: 'Иван', username: 'ivan' }), start_param: 'shorts_cable', ...over,
    };
    pairs.hash = signInitData(pairs, token);
    return new URLSearchParams(pairs).toString();
  };

  it('проверка подписи initData', () => {
    expect(verifyInitData(initData(TG, 1), TG)?.user.id).toBe('1');
    expect(verifyInitData(initData(TG, 1), 'other-token')).toBeNull();
    expect(verifyInitData(initData(TG, 1).replace('ivan', 'hack'), TG)).toBeNull();
    const old = initData(TG, 1, { auth_date: String(Math.floor(Date.now() / 1000) - 2 * 86400) });
    expect(verifyInitData(old, TG)).toBeNull();
  });

  it('вход из Telegram, привязка к e-mail аккаунту, оплата Stars', async () => {
    const tg = await app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData(TG, 42) } });
    expect(tg.statusCode).toBe(200);
    const { token, user } = tg.json();
    expect(user.telegram).toBe(true);
    // повторный вход — тот же пользователь; подпись MAX не подходит для Telegram
    expect((await app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData(TG, 42) } })).json().user.id).toBe(user.id);
    expect((await app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData(MAX, 42) } })).statusCode).toBe(401);
    const bearer = { authorization: `Bearer ${token}` };

    // Stars: счёт, предпроверка, успешная оплата
    fetchMock.mockImplementation(async (url: string) => new Response(JSON.stringify({ ok: true, result: String(url).endsWith('createInvoiceLink') ? 'https://t.me/$inv' : true })));
    const inv = await app.inject({ method: 'POST', url: '/api/billing/stars/init', headers: bearer, payload: { period: 'month' } });
    expect(inv.json()).toMatchObject({ stars: 150, invoiceLink: 'https://t.me/$inv' });
    const orderId = inv.json().orderId;
    const hook = (body: Record<string, unknown>, secret = 'whsec') => app.inject({ method: 'POST', url: '/api/telegram/webhook', headers: { 'x-telegram-bot-api-secret-token': secret }, payload: body });
    expect((await hook({}, 'wrong')).statusCode).toBe(401);
    await hook({ pre_checkout_query: { id: 'pc1', invoice_payload: orderId, currency: 'XTR', total_amount: 150 } });
    const answer = JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
    expect(answer).toMatchObject({ pre_checkout_query_id: 'pc1', ok: true });
    // недоплата не активирует
    await hook({ message: { chat: { id: 42 }, successful_payment: { invoice_payload: orderId, currency: 'XTR', total_amount: 1, telegram_payment_charge_id: 'c0' } } });
    expect((await app.inject({ method: 'GET', url: '/api/me', headers: bearer })).json().user.plan).toBe('free');
    await hook({ message: { chat: { id: 42 }, successful_payment: { invoice_payload: orderId, currency: 'XTR', total_amount: 150, telegram_payment_charge_id: 'c1' } } });
    expect((await app.inject({ method: 'GET', url: '/api/me', headers: bearer })).json().user.plan).toBe('pro');

    // Привязка: код на сайте → ввод в Telegram → один аккаунт, оплата Stars сохранилась
    const site = await register(app, 'ivan-tg@example.ru');
    const code = (await app.inject({ method: 'POST', url: '/api/auth/link-code', headers: { cookie: site.cookie } })).json().code;
    expect((await app.inject({ method: 'POST', url: '/api/auth/link', headers: bearer, payload: { code: '000000' } })).statusCode).toBe(400);
    const linked = await app.inject({ method: 'POST', url: '/api/auth/link', headers: bearer, payload: { code } });
    expect(linked.json().user).toMatchObject({ id: site.user.id, email: 'ivan-tg@example.ru', telegram: true, plan: 'pro' });
    // теперь вход из Telegram ведёт в общий аккаунт; код одноразовый
    expect((await app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData(TG, 42) } })).json().user.id).toBe(site.user.id);
    expect((await app.inject({ method: 'POST', url: '/api/auth/link', headers: bearer, payload: { code } })).statusCode).toBe(400);
  });

  it('MAX: вход и переход на сайт для оплаты', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/auth/max', payload: { initData: initData(MAX, 7) } })).json();
    expect(m.user.max).toBe(true);
    const h = (await app.inject({ method: 'POST', url: '/api/auth/handoff', headers: { authorization: `Bearer ${m.token}` } })).json().token;
    const r = await app.inject({ method: 'POST', url: '/api/auth/handoff/redeem', payload: { token: h } });
    expect(r.json().user.id).toBe(m.user.id);
    expect(String(r.headers['set-cookie'])).toContain('mz=');
    expect((await app.inject({ method: 'POST', url: '/api/auth/handoff/redeem', payload: { token: h } })).statusCode).toBe(400);
  });
});

describe('ЮKassa: СБП и карта', () => {
  let db: Db; let app: FastifyInstance;
  const fetchMock = vi.fn();
  beforeAll(async () => {
    vi.stubGlobal('fetch', fetchMock);
    db = await pgliteDb();
    app = await buildApp(db, config({ yookassa: { shopId: '1349200', secretKey: 'test_key' }, demoPayments: false }));
  });
  afterAll(async () => { vi.unstubAllGlobals(); await app.close(); await db.close(); });

  it('СБП идёт в ЮKassa со способом sbp, карта — без способа; вебхук перепроверяется', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/billing/methods' })).json()).toMatchObject({ sbp: true, card: true, demo: false });
    const { cookie } = await register(app, 'yoo@example.ru');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'p-1', confirmation: { confirmation_url: 'https://yoomoney.test/1' } })));
    const r = await app.inject({ method: 'POST', url: '/api/billing/init', headers: { cookie }, payload: { plan: 'pro', period: 'year', method: 'sbp' } });
    expect(r.json()).toMatchObject({ paymentUrl: 'https://yoomoney.test/1', amount: 2490 });
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(body.payment_method_data).toEqual({ type: 'sbp' });
    expect(body.receipt.customer.email).toBe('yoo@example.ru');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'p-2', confirmation: { confirmation_url: 'https://yoomoney.test/2' } })));
    await app.inject({ method: 'POST', url: '/api/billing/init', headers: { cookie }, payload: { plan: 'pro', period: 'month', method: 'card' } });
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body).payment_method_data).toBeUndefined();

    // уведомление с поддельным статусом: API ЮKassa говорит pending → PRO не включается
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'pending', metadata: { orderId: r.json().orderId } })));
    await app.inject({ method: 'POST', url: '/api/billing/yookassa/notify', payload: { event: 'payment.succeeded', object: { id: 'p-1', status: 'succeeded' } } });
    expect((await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } })).json().user.plan).toBe('free');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'succeeded', metadata: { orderId: r.json().orderId } })));
    await app.inject({ method: 'POST', url: '/api/billing/yookassa/notify', payload: { event: 'payment.succeeded', object: { id: 'p-1' } } });
    expect((await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } })).json().user.plan).toBe('pro');
  });
});
