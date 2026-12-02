import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { FilePlus2, X } from 'lucide-react';
import { db } from '@/db/schema';
import { Button } from '@/components/ui/button';
import type { EstimateRow } from '@/features/estimate/model';
import { addRowsToEstimate } from '@/features/estimate/store';
import { track } from '@/lib/track';
import { useGate } from '@/features/paywall/useGate';

/** Кнопка «В смету»: выбор существующей сметы или новая. */
export function ToEstimateButton({ getRows, title, projectId = null, className }: {
  getRows: () => EstimateRow[] | null;
  title: string;
  projectId?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const gate = useGate();
  const list = useLiveQuery(() => (open ? db.estimates.orderBy('updatedAt').reverse().limit(8).toArray() : []), [open]);
  const go = async (id: string | null) => {
    const rows = getRows();
    if (!rows) return;
    const eid = await addRowsToEstimate(id, rows, title, projectId);
    track('estimate_add');
    navigate(`/estimate/${eid}`);
  };
  return (
    <>
      <Button variant="secondary" className={className} onClick={() => gate('estimate', () => setOpen(true))}><FilePlus2 className="h-4 w-4" />В смету</Button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Добавить в смету" className="w-full max-w-md rounded-t-2xl bg-card p-4 pb-8 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold">Добавить в смету</p>
              <button type="button" aria-label="Закрыть" className="flex h-10 w-10 items-center justify-center" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <Button className="w-full" onClick={() => go(null)}>Новая смета</Button>
            <ul className="mt-3 space-y-2">
              {list?.map((e) => (
                <li key={e.id}><button type="button" onClick={() => go(e.id)} className="flex h-12 w-full items-center rounded-lg border border-border px-4 text-left hover:bg-muted">{e.title} <span className="ml-auto text-sm text-muted-foreground">{e.rows.length} строк</span></button></li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
