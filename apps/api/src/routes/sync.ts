/**
 * Синхронизация данных между устройствами (PRO и «Бригада»).
 * Клиент отправляет изменённые записи, сервер хранит последнюю версию по updatedAt
 * (last-write-wins), удаления — «надгробиями». Забор изменений — по курсору server_ts.
 * Бесплатный тариф не синхронизирует, но и ничего не теряет: данные остаются на устройстве.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { planView } from '../services/billing.js';

export const SYNC_ENTITIES = ['projects', 'notes', 'boards', 'favorites', 'estimates', 'priceBook'] as const;

const Change = z.object({
  entity: z.enum(SYNC_ENTITIES),
  id: z.string().min(1).max(100),
  data: z.unknown().optional(),
  deleted: z.boolean().default(false),
  updatedAt: z.number().int().nonnegative(),
});
const PushBody = z.object({ changes: z.array(Change).max(500) });
const MAX_DOC = 256 * 1024;
const PAGE = 500;

export async function syncRoutes(app: FastifyInstance) {
  const { db } = app;

  const requirePaid = async (userId: string) => {
    const u = (await db.query<{ plan: string; plan_until: Date | null; plan_lifetime: boolean }>(
      'SELECT plan, plan_until, plan_lifetime FROM users WHERE id = $1', [userId],
    )).rows[0];
    return !!u && planView(u).plan !== 'free';
  };

  app.post('/api/sync/push', { preHandler: app.requireUser }, async (req, reply) => {
    if (!(await requirePaid(req.user.sub))) return reply.code(402).send({ error: 'Синхронизация — в PRO' });
    const p = PushBody.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Неверный формат изменений' });
    let applied = 0;
    for (const c of p.data.changes) {
      const data = c.deleted ? null : JSON.stringify(c.data ?? null);
      if (data && data.length > MAX_DOC) continue;
      // Новее — перезаписываем; старее — игнорируем (выиграла более поздняя правка)
      const r = await db.query(
        `INSERT INTO docs (user_id, entity, id, data, deleted, updated_at, server_ts)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, nextval('docs_seq'))
         ON CONFLICT (user_id, entity, id) DO UPDATE
           SET data = EXCLUDED.data, deleted = EXCLUDED.deleted, updated_at = EXCLUDED.updated_at, server_ts = EXCLUDED.server_ts
           WHERE docs.updated_at < EXCLUDED.updated_at
         RETURNING id`,
        [req.user.sub, c.entity, c.id, data, c.deleted, c.updatedAt],
      );
      applied += r.rows.length;
    }
    return { applied };
  });

  app.get<{ Querystring: { since?: string } }>('/api/sync/pull', { preHandler: app.requireUser }, async (req, reply) => {
    if (!(await requirePaid(req.user.sub))) return reply.code(402).send({ error: 'Синхронизация — в PRO' });
    const since = Math.max(0, Number(req.query.since) || 0);
    const r = await db.query<{ entity: string; id: string; data: unknown; deleted: boolean; updated_at: string; server_ts: string }>(
      `SELECT entity, id, data, deleted, updated_at, server_ts FROM docs
       WHERE user_id = $1 AND server_ts > $2 ORDER BY server_ts LIMIT ${PAGE}`,
      [req.user.sub, since],
    );
    const changes = r.rows.map((d) => ({ entity: d.entity, id: d.id, data: d.data, deleted: d.deleted, updatedAt: Number(d.updated_at) }));
    const cursor = r.rows.length ? Number(r.rows[r.rows.length - 1]!.server_ts) : since;
    return { changes, cursor, more: r.rows.length === PAGE };
  });
}
