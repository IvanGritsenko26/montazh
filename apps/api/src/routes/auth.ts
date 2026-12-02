/** Вход по e-mail и паролю. Сессия — JWT в httpOnly-cookie, в клиентском JS токена нет. */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../services/auth.js';
import { planView } from '../services/billing.js';
import { COOKIE } from '../server.js';

const Creds = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, 'Пароль — от 8 символов').max(200),
  name: z.string().trim().max(100).optional(),
  source: z.string().trim().max(40).optional(),
});

interface UserRow { id: string; email: string | null; name: string | null; plan: string; plan_until: Date | null; plan_lifetime: boolean; trial_used: boolean; pass_hash?: string | null }

export function userView(u: UserRow) {
  return { id: u.id, email: u.email, name: u.name, trialUsed: u.trial_used, ...planView(u) };
}

export async function authRoutes(app: FastifyInstance) {
  const setSession = async (reply: FastifyReply, userId: string) => {
    const token = await reply.jwtSign({ sub: userId });
    reply.setCookie(COOKIE, token, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: app.cfg.cookieSecure, maxAge: 180 * 24 * 3600,
    });
  };
  const strict = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

  app.post('/api/auth/register', strict, async (req, reply) => {
    const p = Creds.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: p.error.issues[0]?.message ?? 'Проверьте e-mail и пароль' });
    const { email, password, name, source } = p.data;
    const exists = await app.db.query('SELECT 1 FROM users WHERE email = $1', [email]);
    if (exists.rows.length) return reply.code(409).send({ error: 'Этот e-mail уже зарегистрирован — войдите' });
    const id = randomUUID();
    const r = await app.db.query<UserRow>(
      `INSERT INTO users (id, email, pass_hash, name, first_source) VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, name, plan, plan_until, plan_lifetime, trial_used`,
      [id, email, await hashPassword(password), name ?? null, source ?? null],
    );
    await setSession(reply, id);
    return { user: userView(r.rows[0]!) };
  });

  app.post('/api/auth/login', strict, async (req, reply) => {
    const p = Creds.pick({ email: true, password: true }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Проверьте e-mail и пароль' });
    const r = await app.db.query<UserRow>(
      'SELECT id, email, name, plan, plan_until, plan_lifetime, trial_used, pass_hash FROM users WHERE email = $1', [p.data.email],
    );
    const u = r.rows[0];
    if (!u || !(await verifyPassword(p.data.password, u.pass_hash ?? null))) {
      return reply.code(401).send({ error: 'Неверный e-mail или пароль' });
    }
    await setSession(reply, u.id);
    return { user: userView(u) };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', { preHandler: app.requireUser }, async (req, reply) => {
    const r = await app.db.query<UserRow>(
      'SELECT id, email, name, plan, plan_until, plan_lifetime, trial_used FROM users WHERE id = $1', [req.user.sub],
    );
    if (!r.rows[0]) return reply.code(401).send({ error: 'Войдите в аккаунт' });
    return { user: userView(r.rows[0]) };
  });
}
