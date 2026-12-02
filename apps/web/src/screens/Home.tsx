import { Link } from 'react-router-dom';
import { BookOpen, Cable, FolderOpen, LayoutGrid, ShieldCheck, Zap } from 'lucide-react';
import { OfflineBadge } from '@/components/layout/OfflineBadge';

const TILES = [
  { to: '/calc/cable', title: 'Сечение кабеля', sub: 'ПУЭ табл. 1.3.4–1.3.7', icon: Cable },
  { to: '/calc/breaker', title: 'Автомат и УЗО', sub: 'номинал, кривая, уставка', icon: ShieldCheck },
  { to: '/calc/appliance', title: 'Прибор → решение', sub: 'кабель + автомат + УЗО', icon: Zap },
  { to: '/board', title: 'Конструктор щита', sub: 'группы, DIN, спецификация', icon: LayoutGrid },
  { to: '/handbook', title: 'Справочник норм', sub: 'ПУЭ, СП 256, ГОСТ Р 50571', icon: BookOpen },
  { to: '/projects', title: 'Мои проекты', sub: 'объекты и заметки', icon: FolderOpen },
];

export function HomeScreen() {
  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[32px] font-semibold uppercase leading-none tracking-wide">Монтаж</h1>
          <p className="mt-2 text-muted-foreground">Второй электрик в кармане, который знает ПУЭ наизусть</p>
        </div>
        <OfflineBadge />
      </header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {TILES.map((t, i) => (
          <Link key={t.to} to={t.to} className={`flex min-h-[120px] flex-col justify-between rounded-lg border border-border p-4 shadow-sm transition active:scale-[0.98] ${i === 0 ? 'bg-primary text-primary-foreground' : 'bg-card hover:border-primary/60'}`}>
            <t.icon className="h-7 w-7" strokeWidth={1.75} />
            <span>
              <span className="block font-semibold leading-tight">{t.title}</span>
              <span className={`mt-1 block text-xs ${i === 0 ? 'opacity-80' : 'text-muted-foreground'}`}>{t.sub}</span>
            </span>
          </Link>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Все калькуляторы бесплатны и работают без сети после первого открытия.</p>
    </div>
  );
}
