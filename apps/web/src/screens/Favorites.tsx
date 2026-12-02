import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Star } from 'lucide-react';
import { db, type Favorite } from '@/db/schema';
import { TopBar } from '@/components/layout/AppShell';

const href = (f: Favorite) => (f.kind === 'calc' ? `/calc/${f.ref}` : f.kind === 'board' ? `/board/${f.ref}` : `/handbook/${f.ref}`);
const kindLabel: Record<Favorite['kind'], string> = { calc: 'Расчёт', board: 'Щит', norm: 'Норма' };

export function FavoritesScreen() {
  const list = useLiveQuery(() => db.favorites.orderBy('createdAt').reverse().toArray(), []);
  return (
    <div>
      <TopBar title="Избранное" back />
      {list && list.length === 0 ? (
        <p className="text-muted-foreground">Пока пусто. Нажмите <Star className="inline h-4 w-4" /> в шапке расчёта, щита или нормы — они появятся здесь.</p>
      ) : null}
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card empty:hidden">
        {list?.map((f) => (
          <li key={f.id}>
            <Link to={href(f)} className="flex min-h-[56px] items-center gap-3 px-4 py-2 hover:bg-muted/50">
              <span className="flex-1">
                <span className="block text-xs text-muted-foreground">{kindLabel[f.kind]}</span>
                <span className="block font-semibold">{f.title}</span>
              </span>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
