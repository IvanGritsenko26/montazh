/**
 * Общие типы клиента и сервера (фаза 2: синхронизация).
 * Команды outbox — по offline_and_sw.outbox_sync.
 */
export type SyncCommandType =
  | 'SAVE_PROJECT'
  | 'SAVE_CALC'
  | 'SAVE_BOARD'
  | 'ADD_MEASUREMENT'
  | 'UPDATE_TASK_STATUS'
  | 'ADD_MATERIAL_REQUEST'
  | 'CREATE_ACT';

export interface SyncCommand<T = unknown> {
  /** id команды = idempotencyKey */
  id: string;
  type: SyncCommandType;
  payload: T;
  createdAt: number;
  attempts: number;
  status: 'pending' | 'sent' | 'conflict' | 'error';
}
export * from './plans';
