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

/** Сохранённый щит: состояние конструктора + данные для паспорта. */
export interface SavedBoard {
  id: string;
  projectId: string | null;
  title: string;
  /** Состояние BoardTab (StoredBoard) */
  state: unknown;
  passport: { address: string; customer: string; date: string; note: string; showQr: boolean };
  createdAt: number;
  updatedAt: number;
}

export interface Favorite {
  id: string;
  kind: 'calc' | 'board' | 'norm';
  /** calc id, board id или якорь нормы */
  ref: string;
  title: string;
  createdAt: number;
}

export interface Estimate {
  id: string;
  projectId: string | null;
  title: string;
  rows: import('@/features/estimate/model').EstimateRow[];
  /** id надбавок из SURCHARGES с процентом (можно править) */
  surcharges: { id: string; label: string; percent: number }[];
  tax: import('@/features/estimate/model').TaxMode;
  createdAt: number;
  updatedAt: number;
}

/** Правка расценки пользователем: id работы → цена, ₽ */
export interface PriceOverride { id: string; price: number }

export const db = new Dexie('montazh') as Dexie & {
  projects: EntityTable<Project, 'id'>;
  notes: EntityTable<Note, 'id'>;
  boards: EntityTable<SavedBoard, 'id'>;
  favorites: EntityTable<Favorite, 'id'>;
  estimates: EntityTable<Estimate, 'id'>;
  priceBook: EntityTable<PriceOverride, 'id'>;
};

db.version(1).stores({
  projects: 'id, updatedAt',
  notes: 'id, projectId, createdAt',
});
db.version(2).stores({
  boards: 'id, projectId, updatedAt',
  favorites: 'id, &[kind+ref], createdAt',
});
db.version(3).stores({
  estimates: 'id, projectId, updatedAt',
  priceBook: 'id',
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
  boards?: SavedBoard[];
  favorites?: Favorite[];
  estimates?: Estimate[];
  priceBook?: PriceOverride[];
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'montazh',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: await db.projects.toArray(),
    notes: await db.notes.toArray(),
    boards: await db.boards.toArray(),
    favorites: await db.favorites.toArray(),
    estimates: await db.estimates.toArray(),
    priceBook: await db.priceBook.toArray(),
  };
}

export async function importBackup(data: unknown): Promise<number> {
  const b = data as Partial<Backup>;
  if (b?.app !== 'montazh' || !Array.isArray(b.projects)) throw new Error('Это не резервная копия «Монтажа»');
  await db.transaction('rw', [db.projects, db.notes, db.boards, db.favorites, db.estimates, db.priceBook], async () => {
    await db.projects.bulkPut(b.projects!);
    if (Array.isArray(b.notes)) await db.notes.bulkPut(b.notes);
    if (Array.isArray(b.boards)) await db.boards.bulkPut(b.boards);
    if (Array.isArray(b.favorites)) await db.favorites.bulkPut(b.favorites);
    if (Array.isArray(b.estimates)) await db.estimates.bulkPut(b.estimates);
    if (Array.isArray(b.priceBook)) await db.priceBook.bulkPut(b.priceBook);
  });
  return b.projects.length;
}
