import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ChevronRight, Search } from 'lucide-react';
import { HANDBOOK_CHECKED_AT, NORM_CARDS, NORM_DOCS, docById, searchNorms } from '@montazh/norms-data/handbook';
import { NORMS_VERSION } from '@montazh/norms-data/version';
import { NormCardTable } from '@/components/calc-kit/kit';
import { TopBar } from '@/components/layout/AppShell';
import { cn } from '@/lib/utils';
import { FavoriteStar } from '@/components/FavoriteStar';

export function HandbookScreen() {
  const [q, setQ] = useState('');
  const [doc, setDoc] = useState<string | null>(null);
  const cards = useMemo(() => searchNorms(q).filter((c) => !doc || c.docId === doc), [q, doc]);
  return (
    <div>
      <TopBar title="Справочник" />
      <label className="relative mb-3 block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="узо, просадка, 7.1.79" className="h-12 w-full rounded-lg border border-border bg-card pl-10 pr-3 outline-none focus:ring-2 focus:ring-primary/50" />
      </label>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <button type="button" onClick={() => setDoc(null)} className={cn('h-9 shrink-0 rounded-full border px-3 text-sm', !doc ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>Все</button>
        {NORM_DOCS.map((d) => (
          <button key={d.id} type="button" onClick={() => setDoc(d.id)} className={cn('h-9 shrink-0 rounded-full border px-3 text-sm', doc === d.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>{d.short}</button>
        ))}
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {cards.map((c) => (
          <li key={c.id}>
            <Link to={`/handbook/${c.id}`} className="flex min-h-[60px] items-center gap-3 px-4 py-2 hover:bg-muted/50">
              <span className="flex-1">
                <span className="block font-mono text-xs text-muted-foreground">{docById(c.docId)?.short} · {c.point}</span>
                <span className="block font-medium leading-snug">{c.title}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      {!cards.length ? <p className="mt-3 text-muted-foreground">Ничего не нашлось.</p> : null}
      <p className="mt-6 text-xs text-muted-foreground">{NORM_CARDS.length} карточек · {NORMS_VERSION.edition} · сверено {HANDBOOK_CHECKED_AT}</p>
    </div>
  );
}

export function HandbookCardScreen() {
  const { anchor } = useParams();
  const card = NORM_CARDS.find((c) => c.id === anchor);
  if (!card) return <Navigate to="/handbook" replace />;
  const doc = docById(card.docId);
  return (
    <article className="max-w-[680px] space-y-4">
      <TopBar title={card.point} back right={<FavoriteStar kind="norm" refId={card.id} title={`${doc?.short ?? ''} ${card.point} — ${card.title}`} />} />
      <p className="font-mono text-xs text-muted-foreground">{doc?.title} · {doc?.edition}</p>
      <h2 className="text-xl font-semibold leading-snug">{card.title}</h2>
      {card.body?.map((p, i) => <p key={i} className="leading-relaxed">{p}</p>)}
      {card.facts?.length ? <ul className="list-disc space-y-1 pl-5">{card.facts.map((f, i) => <li key={i}>{f}</li>)}</ul> : null}
      <NormCardTable card={card} />
      {card.note ? <p className="text-sm text-muted-foreground">{card.note}</p> : null}
      {card.usedIn?.length ? (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Где используется</p>
          <div className="flex flex-wrap gap-2">
            {card.usedIn.map((u) => <Link key={u.to + u.label} to={u.to} className="inline-flex h-10 items-center rounded-lg border border-border px-3 text-sm hover:border-primary">{u.label}</Link>)}
          </div>
        </div>
      ) : null}
    </article>
  );
}
