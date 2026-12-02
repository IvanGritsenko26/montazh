'use client'

// Офлайн-прозрачная отправка: онлайн → обычный fetch; офлайн или сетевой сбой →
// команда в IndexedDB-очередь (Command Sourcing). Возвращает флаг queued,
// чтобы UI показал «Сохранено на устройстве, уйдёт при синхронизации».

import { enqueueCommand, type CommandType } from './idb'
import { flushQueue } from './sync'

export type SubmitResult =
  | { queued: true }
  | { queued: false; ok: true; data: unknown }
  | { queued: false; ok: false; status: number; error: string; data?: unknown }

export async function submitOfflineAware(
  type: CommandType,
  payload: Record<string, unknown>,
  url: string,
  method: 'POST' | 'PATCH' = 'POST'
): Promise<SubmitResult> {
  const tryFetch = async (): Promise<SubmitResult> => {
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) return { queued: false, ok: true, data }
      return {
        queued: false, ok: false, status: res.status,
        error: (data as { error?: string }).error ?? `Ошибка ${res.status}`,
        data,
      }
    } catch {
      return null as unknown as SubmitResult // сетевой сбой → очередь
    }
  }

  if (navigator.onLine) {
    const result = await tryFetch()
    if (result) {
      // Сервер доступен, но 503 (например, SW не смог пробиться) — тоже в очередь,
      // если команда поддерживается офлайн-очередью
      if (!result.ok && result.status === 503) {
        await enqueueCommand(type, payload)
        void flushQueue().catch(() => undefined)
        return { queued: true }
      }
      return result
    }
  }

  await enqueueCommand(type, payload)
  // Мгновенно отражаем новую команду в индикаторе шапки
  const { useOfflineStore } = await import('@/stores/offline')
  await useOfflineStore.getState().refresh()
  return { queued: true }
}
