import { db, newId, type Estimate } from '@/db/schema';
import type { EstimateRow } from './model';

/** Добавляет строки в смету (или создаёт новую) и возвращает её id. */
export async function addRowsToEstimate(estimateId: string | null, rows: EstimateRow[], title: string, projectId: string | null = null): Promise<string> {
  const now = Date.now();
  if (estimateId) {
    const e = await db.estimates.get(estimateId);
    if (e) {
      await db.estimates.update(estimateId, { rows: [...e.rows, ...rows], updatedAt: now });
      return estimateId;
    }
  }
  const e: Estimate = { id: newId(), projectId, title, rows, surcharges: [], tax: 'none', createdAt: now, updatedAt: now };
  await db.estimates.add(e);
  return e.id;
}
