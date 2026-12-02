import { describe, expect, it } from 'vitest';
import { diffLocal, fingerprint } from '../src/features/sync/sync';

const empty = { projects: [], notes: [], boards: [], favorites: [], estimates: [], priceBook: [] };

describe('синхронизация: что отправлять', () => {
  it('новые и изменённые записи уходят, неизменённые — нет', () => {
    const a = { id: 'a', title: 'Кухня', updatedAt: 5 };
    const b = { id: 'b', title: 'Ванная', updatedAt: 6 };
    const hashes = { 'projects:a': fingerprint(a), 'projects:b': fingerprint({ ...b, title: 'Старое' }) };
    const out = diffLocal({ ...empty, projects: [a, b] }, hashes, 100);
    expect(out).toEqual([{ entity: 'projects', id: 'b', data: b, deleted: false, updatedAt: 6 }]);
  });

  it('удалённая на устройстве запись уходит «надгробием»', () => {
    const out = diffLocal(empty, { 'boards:x:1': 'h' }, 100);
    expect(out).toEqual([{ entity: 'boards', id: 'x:1', deleted: true, updatedAt: 100 }]);
  });

  it('запись без updatedAt получает время обнаружения', () => {
    const out = diffLocal({ ...empty, priceBook: [{ id: 'w1' }] }, {}, 42);
    expect(out[0]!.updatedAt).toBe(42);
  });
});
