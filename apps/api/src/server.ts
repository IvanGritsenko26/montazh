/**
 * HTTP-сервер «Монтаж»: вход по e-mail, план пользователя, оплата (Т-Банк СБП,
 * ЮKassa карты, демо без ключей), синхронизация данных PRO.
 * buildApp() не слушает порт — так его удобно проверять через app.inject() в тестах.
 */
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import type { Config } from './config.js';
import type { Db } from './db.js';
import { authRoutes } from './routes/auth.js';
import { billingRoutes } from './routes/billing.js';
import { syncRoutes } from './routes/sync.js';
import { platformRoutes } from './routes/platform.js';

export const COOKIE = 'mz';

declare module '@fastify/jwt' {
  interface FastifyJWT { payload: { sub: string }; user: { sub: string } }
}

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
    cfg: Config;
    requireUser: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export async function buildApp(db: Db, cfg: Config, opts: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 2 * 1024 * 1024, trustProxy: true });
  app.decorate('db', db);
  app.decorate('cfg', cfg);

  // Т-Банк может прислать уведомление form-urlencoded
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(String(body))));
  });

  await app.register(cookie);
  await app.register(jwt, { secret: cfg.jwtSecret, cookie: { cookieName: COOKIE, signed: false }, sign: { expiresIn: '180d' } });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  app.decorate('requireUser', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'Войдите в аккаунт' });
    }
  });

  app.get('/api/health', async () => ({ ok: true }));
  await app.register(authRoutes);
  await app.register(billingRoutes);
  await app.register(syncRoutes);
  await app.register(platformRoutes);
  return app;
}
