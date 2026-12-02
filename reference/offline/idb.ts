'use client'

// ============================================================
//  Офлайн-ядро (фаза 2 по спеке): Command Sourcing в IndexedDB.
//  Очередь команд переживает перезагрузку страницы и офлайн-режим;
//  при появлении сети команды отправляются последовательно (sync.ts).
//  Конфликты сервер помечает 409 → команда получает status='conflict',
//  разрешение — вручную (прораб/монтажник), см. resolveConflict.
// ============================================================

export type CommandType =
  | 'ADD_MEASUREMENT'        // payload: { objectId, name, quantity, unit, estimateItemId?, notes?, gpsLat?, gpsLng?, photoDataUrl? }
  | 'UPDATE_TASK_STATUS'     // payload: { taskId, status, force? }
  | 'ADD_MATERIAL_REQUEST'   // payload: { objectId, name, quantity, unit, urgency, estimateItemId?, notes? }

export type CommandStatus = 'pending' | 'syncing' | 'conflict' | 'error'

export interface QueuedCommand {
  id: string
  type: CommandType
  payload: Record<string, unknown>
  createdAt: number
  attempts: number
  status: CommandStatus
  lastError?: string
  serverData?: unknown      // ответ сервера при конфликте (для сравнения версий)
}

export interface CacheEntry {
  key: string
  data: unknown
  updatedAt: number
}

const DB_NAME = 'montazh-offline'
const DB_VERSION = 1
const QUEUE_STORE = 'command_queue'
const CACHE_STORE = 'api_cache'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const database = req.result
      if (!database.objectStoreNames.contains(QUEUE_STORE)) {
        const store = database.createObjectStore(QUEUE_STORE, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt')
        store.createIndex('status', 'status')
      }
      if (!database.objectStoreNames.contains(CACHE_STORE)) {
        database.createObjectStore(CACHE_STORE, { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const t = database.transaction(storeName, mode)
        const req = fn(t.objectStore(storeName))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
        t.oncomplete = () => database.close()
      })
  )
}

// ---------- Очередь команд ----------

export async function enqueueCommand(
  type: CommandType,
  payload: Record<string, unknown>
): Promise<QueuedCommand> {
  const cmd: QueuedCommand = {
    id: crypto.randomUUID(),
    type,
    payload,
    createdAt: Date.now(),
    attempts: 0,
    status: 'pending',
  }
  await tx(QUEUE_STORE, 'readwrite', (s) => s.add(cmd))
  return cmd
}

export async function getQueue(): Promise<QueuedCommand[]> {
  const all = await tx<QueuedCommand[]>(QUEUE_STORE, 'readonly', (s) => s.getAll() as IDBRequest<QueuedCommand[]>)
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

export async function updateCommand(cmd: QueuedCommand): Promise<void> {
  await tx(QUEUE_STORE, 'readwrite', (s) => s.put(cmd))
}

export async function removeCommand(id: string): Promise<void> {
  await tx(QUEUE_STORE, 'readwrite', (s) => s.delete(id))
}

export async function countByStatus(): Promise<Record<CommandStatus, number>> {
  const all = await getQueue()
  const acc: Record<CommandStatus, number> = { pending: 0, syncing: 0, conflict: 0, error: 0 }
  for (const c of all) acc[c.status] = (acc[c.status] ?? 0) + 1
  return acc
}

// ---------- Кэш чтения (офлайн-доступ к задачам/объектам) ----------

export async function cacheSet(key: string, data: unknown): Promise<void> {
  await tx(CACHE_STORE, 'readwrite', (s) => s.put({ key, data, updatedAt: Date.now() }))
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const entry = await tx<CacheEntry | undefined>(CACHE_STORE, 'readonly', (s) => s.get(key))
  return entry ? (entry.data as T) : null
}
