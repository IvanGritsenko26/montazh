'use client'

// ============================================================
//  Sync-менеджер офлайн-очереди (sync_strategy из спеки):
//  «Очередь команд в IndexedDB. При появлении сети — последовательная
//  отправка. При конфликте — флаг 'conflict' и ручное разрешение».
// ============================================================

import {
  enqueueCommand, getQueue, updateCommand, removeCommand, countByStatus,
  type QueuedCommand, type CommandType,
} from './idb'

async function post(url: string, body: unknown, method = 'POST'): Promise<Response> {
  return fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** Исполнители команд: маппинг типа команды на REST-эндпоинт */
const EXECUTORS: Record<CommandType, (payload: Record<string, unknown>) => Promise<Response>> = {
  ADD_MEASUREMENT: (p) =>
    post(`/api/objects/${p.objectId}/measurements`, p),
  UPDATE_TASK_STATUS: (p) =>
    post(`/api/tasks/${p.taskId}`, { status: p.status, force: p.force }, 'PATCH'),
  ADD_MATERIAL_REQUEST: (p) =>
    post(`/api/objects/${p.objectId}/material-requests`, p),
}

export interface FlushResult {
  sent: number
  conflicts: number
  errors: number
  stopped: 'done' | 'offline' | 'unauthorized' | 'server-error'
}

let flushing = false

/** Последовательная отправка очереди. Безопасно вызывать параллельно — второй вызов дождётся. */
export async function flushQueue(): Promise<FlushResult> {
  if (flushing) return { sent: 0, conflicts: 0, errors: 0, stopped: 'done' }
  flushing = true
  const result: FlushResult = { sent: 0, conflicts: 0, errors: 0, stopped: 'done' }

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      result.stopped = 'offline'
      return result
    }
    const queue = await getQueue()
    for (const cmd of queue) {
      if (cmd.status === 'conflict') continue // конфликт ждёт ручного решения
      try {
        cmd.status = 'syncing'
        await updateCommand(cmd)
        const res = await EXECUTORS[cmd.type](cmd.payload)

        if (res.ok) {
          await removeCommand(cmd.id)
          result.sent++
          continue
        }
        if (res.status === 401) {
          cmd.status = 'pending'
          cmd.lastError = 'Требуется вход'
          await updateCommand(cmd)
          result.stopped = 'unauthorized'
          return result
        }
        if (res.status === 409) {
          // Конфликт по спеке: флаг 'conflict' + ручное разрешение
          cmd.status = 'conflict'
          cmd.attempts += 1
          cmd.lastError = (await res.json().catch(() => ({}))).error ?? 'Конфликт с сервером'
          cmd.serverData = await res.json().catch(() => null)
          await updateCommand(cmd)
          result.conflicts++
          continue
        }
        if (res.status >= 500) {
          cmd.status = 'pending'
          cmd.lastError = 'Сервер недоступен, повторим позже'
          await updateCommand(cmd)
          result.stopped = 'server-error'
          return result
        }
        // 400/404/422 — команда не пройдёт никогда; помечаем на разбор пользователю
        const err = await res.json().catch(() => ({}))
        cmd.status = 'error'
        cmd.attempts += 1
        cmd.lastError = (err as { error?: string }).error ?? `Ошибка ${res.status}`
        await updateCommand(cmd)
        result.errors++
      } catch {
        // Сетевой сбой — прерываем, команда остаётся pending
        cmd.status = 'pending'
        await updateCommand(cmd)
        result.stopped = 'offline'
        return result
      }
    }
    return result
  } finally {
    flushing = false
  }
}

export type ConflictResolution = 'discard' | 'force'

/**
 * Разрешение конфликта (по спеке — вручную):
 *  discard — принять серверную версию, команду удалить;
 *  force   — отправить свою версию принудительно (повторная попытка).
 */
export async function resolveConflict(id: string, resolution: ConflictResolution): Promise<void> {
  const queue = await getQueue()
  const cmd = queue.find((c) => c.id === id)
  if (!cmd || cmd.status !== 'conflict') return
  if (resolution === 'discard') {
    await removeCommand(id)
    return
  }
  cmd.payload = { ...cmd.payload, force: true }
  cmd.status = 'pending'
  await updateCommand(cmd)
  await flushQueue()
}

/** Регистрация слушателей: онлайн-событие, периодический пульс */
export function startAutoSync(onAfterFlush?: () => void): () => void {
  const tick = async () => {
    const counts = await countByStatus()
    if (counts.pending > 0) {
      const r = await flushQueue()
      if (r.sent > 0 || r.conflicts > 0) onAfterFlush?.()
    }
  }
  const online = () => { void tick() }
  window.addEventListener('online', online)
  const timer = window.setInterval(tick, 30000)
  void tick()
  return () => {
    window.removeEventListener('online', online)
    window.clearInterval(timer)
  }
}

// Реэкспорт для UI-сторa
export { enqueueCommand, getQueue, countByStatus }
