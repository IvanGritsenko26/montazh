import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../src/config.js';
import { migrate, type Db } from '../src/db.js';
import { buildApp } from '../src/server.js';
import { calcToken } from '../src/services/tbank.js';

const TBANK = { terminalKey: 'TestTerminal', password: 'pw', taxation: 'usn_income', ffdVersion: '1.2', apiUrl: 'https://tbank.test' };

function config(over: Partial<Config> = {}): Config {
  return {
    port: 0, databaseUrl: '', jwtSecret: 'test-secret', siteUrl: 'https://montazh.test', cookieSecure: false,
    tbank: null, yookassa: null, telegramBotToken: '', maxBotToken: '', demoPayments: true, ...over,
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
