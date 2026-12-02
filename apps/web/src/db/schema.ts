/**
 * Локальная БД (IndexedDB через Dexie). UI пишет данные только сюда
 * (hard_rules); синхронизация с сервером — фаза 2 через outbox.
 */
import Dexie, { type EntityTable } from 'dexie';

export interface Project {
  id: string;
  title: string;
  address?: string;
  customer?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Note {
  id: string;
  projectId: string;
  text: string;
  createdAt: number;
}

export const db = new Dexie('montazh') as Dexie & {
  projects: EntityTable<Project, 'id'>;
  notes: EntityTable<Note, 'id'>;
};

db.version(1).stores({
  projects: 'id, updatedAt',
  notes: 'id, projectId, createdAt',
});

/** Лимит бесплатного тарифа (TARIFFS: 3 проекта). Уже созданные проекты не блокируются. */
export const FREE_PROJECT_LIMIT = 3;

export function newId(): string {
  return crypto.randomUUID();
}

export interface Backup {
  app: 'montazh';
  version: 1;
  exportedAt: string;
  projects: Project[];
  notes: Note[];
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'montazh',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: await db.projects.toArray(),
    notes: await db.notes.toArray(),
  };
}

export async function importBackup(data: unknown): Promise<number> {
  const b = data as Partial<Backup>;
  if (b?.app !== 'montazh' || !Array.isArray(b.projects)) throw new Error('Это не резервная копия «Монтажа»');
  await db.transaction('rw', db.projects, db.notes, async () => {
    await db.projects.bulkPut(b.projects!);
    if (Array.isArray(b.notes)) await db.notes.bulkPut(b.notes);
  });
  return b.projects.length;
}
