/**
 * Синхронизация между устройствами (PRO). Локальная база остаётся главной:
 * UI пишет только в IndexedDB, а синхронизация сравнивает записи с последним
 * отправленным снимком (отпечаток JSON), отправляет изменения и удаления,
 * затем забирает чужие правки по курсору. Конфликт — побеждает более поздняя правка.
 */
import { db } from '@/db/schema';
import { api } from '@/lib/api';

export const SYNC_TABLES = ['projects', 'notes', 'boards', 'favorites', 'estimates', 'priceBook'] as const;
type Entity = (typeof SYNC_TABLES)[number];

interface Change { entity: Entity; id: string; data?: unknown; deleted: boolean; updatedAt: number }
interface SyncState { cursor: number; hashes: Record<string, string>; at: number | null }

const KEY = 'montazh-sync';

export function fingerprint(v: unknown): string {
  const s = JSON.stringify(v);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

export function loadState(): SyncState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as SyncState;
    if (s && typeof s.cursor === 'number' && s.hashes) return s;
  } catch { /* первый запуск */ }
  return { cursor: 0, hashes: {}, at: null };
}
function saveState(s: SyncState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* переполнено — повторим в следующий раз */ }
}
export function resetSyncState() {
  try { localStorage.removeItem(KEY); } catch { /* ничего */ }
}

/** Что изменилось локально с последней синхронизации (чистая функция — проверяется тестом). */
export function diffLocal(local: Record<Entity, { id: string; updatedAt?: number; createdAt?: number }[]>, hashes: Record<string, string>, now = Date.now()): Change[] {
  const out: Change[] = [];
  const seen = new Set<string>();
  for (const entity of SYNC_TABLES) {
    for (const rec of local[entity] ?? []) {
      const key = `${entity}:${rec.id}`;
      seen.add(key);
      if (hashes[key] !== fingerprint(rec)) out.push({ entity, id: rec.id, data: rec, deleted: false, updatedAt: rec.updatedAt ?? now });
    }
  }
  for (const key of Object.keys(hashes)) {
    if (seen.has(key)) continue;
    const i = key.indexOf(':');
    out.push({ entity: key.slice(0, i) as Entity, id: key.slice(i + 1), deleted: true, updatedAt: now });
  }
  return out;
}

let running: Promise<void> | null = null;

export function syncNow(): Promise<void> {
  running ??= run().finally(() => { running = null; });
  return running;
}

async function run(): Promise<void> {
  const state = loadState();
  const local = {} as Record<Entity, { id: string; updatedAt?: number }[]>;
  for (const t of SYNC_TABLES) local[t] = (await db.table(t).toArray()) as { id: string }[];

  const changes = diffLocal(local, state.hashes);
  for (let i = 0; i < changes.length; i += 200) {
    const part = changes.slice(i, i + 200);
    await api('/api/sync/push', { body: { changes: part } });
    for (const c of part) {
      const key = `${c.entity}:${c.id}`;
      if (c.deleted) delete state.hashes[key];
      else state.hashes[key] = fingerprint(c.data);
    }
    saveState(state);
  }

  for (;;) {
    const r = await api<{ changes: Change[]; cursor: number; more: boolean }>(`/api/sync/pull?since=${state.cursor}`);
    for (const c of r.changes) {
      if (!SYNC_TABLES.includes(c.entity)) continue;
      const key = `${c.entity}:${c.id}`;
      if (c.deleted) {
        await db.table(c.entity).delete(c.id);
        delete state.hashes[key];
      } else if (c.data && typeof c.data === 'object') {
        try {
          await db.table(c.entity).put(c.data);
          state.hashes[key] = fingerprint(c.data);
        } catch { /* дубль избранного с другим id — оставляем локальный */ }
      }
    }
    state.cursor = r.cursor;
    saveState(state);
    if (!r.more) break;
  }
  state.at = Date.now();
  saveState(state);
}
