import { useLiveQuery } from 'dexie-react-hooks';
import { Star } from 'lucide-react';
import { db, newId, type Favorite } from '@/db/schema';
import { cn } from '@/lib/utils';

/** Звезда «В избранное» в шапке экрана. */
export function FavoriteStar({ kind, refId, title }: { kind: Favorite['kind']; refId: string; title: string }) {
  const fav = useLiveQuery(() => db.favorites.where('[kind+ref]').equals([kind, refId]).first(), [kind, refId]);
  const toggle = async () => {
    if (fav) await db.favorites.delete(fav.id);
    else await db.favorites.add({ id: newId(), kind, ref: refId, title, createdAt: Date.now() });
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={!!fav} aria-label={fav ? 'Убрать из избранного' : 'В избранное'} className="flex h-12 w-12 items-center justify-center rounded-lg hover:bg-muted">
      <Star className={cn('h-6 w-6', fav ? 'fill-primary text-primary' : 'text-muted-foreground')} strokeWidth={1.75} />
    </button>
  );
}
