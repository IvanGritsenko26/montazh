import { useLiveQuery } from 'dexie-react-hooks';
import { RotateCcw } from 'lucide-react';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { db } from '@/db/schema';
import { PRICE_BOOK_DATE, REGIONS, ratePrice, WORK_RATES } from '@/features/estimate/priceBook';
import { useEstimateSettings, useRegionK } from '@/stores/estimate';
import { parseNum } from '@/lib/utils';

export function PricesScreen() {
  const { regionId, setRegion } = useEstimateSettings();
  const k = useRegionK();
  const list = useLiveQuery(() => db.priceBook.toArray(), []);
  const overrides = Object.fromEntries((list ?? []).map((o) => [o.id, o.price]));
  const groups = [...new Set(WORK_RATES.map((w) => w.group))];
  return (
    <div className="space-y-5">
      <TopBar title="Мои расценки" back />
      <p className="text-muted-foreground">Стартовые цены — ориентир на {PRICE_BOOK_DATE}. Выберите регион и поправьте под себя: новые сметы возьмут ваши цены.</p>
      <select value={regionId} onChange={(e) => setRegion(e.target.value)} className="h-12 w-full rounded-lg border border-border bg-card px-3" aria-label="Регион">
        {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label} · коэффициент {String(r.k).replace('.', ',')}</option>)}
      </select>
      {groups.map((g) => (
        <section key={g}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {WORK_RATES.filter((w) => w.group === g).map((w) => {
              const own = overrides[w.id] !== undefined;
              return (
                <li key={`${w.id}-${own}-${k}`} className="flex items-center gap-2 px-3 py-2">
                  <span className="flex-1 text-sm">{w.name}<span className="text-muted-foreground"> · {w.unit}</span></span>
                  <input className={`h-11 w-24 rounded-lg border bg-background px-2 text-right tabular-nums ${own ? 'border-primary' : 'border-border'}`} inputMode="decimal"
                    defaultValue={ratePrice(w, k, overrides)} aria-label={`Цена: ${w.name}`}
                    onBlur={(e) => { const v = parseNum(e.target.value, NaN); if (Number.isFinite(v) && v !== ratePrice(w, k, overrides)) db.priceBook.put({ id: w.id, price: v }); }} />
                  <span className="w-4 text-sm text-muted-foreground">₽</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Button variant="secondary" onClick={() => { if (window.confirm('Сбросить все свои цены к стартовым?')) db.priceBook.clear(); }}><RotateCcw className="h-4 w-4" />Сбросить к стартовым</Button>
    </div>
  );
}
