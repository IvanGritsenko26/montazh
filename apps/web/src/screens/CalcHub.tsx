import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search } from 'lucide-react';
import { CALCS } from '@/lib/calcRegistry';
import { TopBar } from '@/components/layout/AppShell';

const GROUPS = ['Кабель', 'Защита', 'Нагрузка', 'Свет', 'Шаблоны'] as const;

export function CalcHubScreen() {
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const list = CALCS.filter((c) => !query || `${c.title} ${c.hint}`.toLowerCase().includes(query));
  return (
    <div>
      <TopBar title="Расчёты" />
      <label className="relative mb-5 block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти расчёт" className="h-12 w-full rounded-lg border border-border bg-card pl-10 pr-3 outline-none focus:ring-2 focus:ring-primary/50" />
      </label>
      <div className="space-y-6">
        {GROUPS.map((g) => {
          const items = list.filter((c) => c.group === g);
          if (!items.length) return null;
          return (
            <section key={g}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                {items.map((c) => (
                  <li key={c.id}>
                    <Link to={`/calc/${c.id}`} className="flex min-h-[60px] items-center gap-3 px-4 py-2 hover:bg-muted/50">
                      <span className="flex-1">
                        <span className="block font-semibold">{c.title}</span>
                        <span className="block text-sm text-muted-foreground">{c.hint}</span>
                      </span>
                      <ChevronRight className="h-5 w-5 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {!list.length ? <p className="text-muted-foreground">Ничего не нашлось. Попробуйте «кабель» или «узо».</p> : null}
      </div>
    </div>
  );
}
