/** Демо-объект «Бригады» без регистрации, только чтение (landing.order_by_segment). */
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, Circle, Clock, FileText, MapPin } from 'lucide-react';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { useGate } from '@/features/paywall/useGate';
import { cn } from '@/lib/utils';

const STAGES = [
  { name: 'Черновой монтаж', sum: 148000, paid: 148000 },
  { name: 'Щит и расключение', sum: 62000, paid: 30000 },
  { name: 'Чистовой монтаж', sum: 54000, paid: 0 },
];
const TASKS = [
  { who: 'Алексей', what: 'Штробы, кухня и коридор', done: true },
  { who: 'Михаил', what: 'Прокладка ВВГнг(А)-LS 3×2,5, комнаты', done: true },
  { who: 'Алексей', what: 'Сборка щита, 36 модулей', done: false },
];
const MEASURES = [
  { name: 'Кабель ВВГнг(А)-LS 3×2,5', qty: '214 м', at: 'кухня · 9:42', geo: true },
  { name: 'Кабель ВВГнг(А)-LS 3×1,5', qty: '96 м', at: 'комнаты · 11:05', geo: true },
  { name: 'Подрозетники, бетон', qty: '38 шт', at: 'вся квартира · 14:20', geo: false },
];
const rub = (n: number) => n.toLocaleString('ru-RU') + ' ₽';

export function DemoScreen() {
  const gate = useGate();
  const pro = () => gate('brigada', () => undefined, 'Демо: ЖК «Северный», кв. 45 · 3 этапа · 264 000 ₽');
  return (
    <div className="space-y-6">
      <TopBar title="Демо-объект" back />
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">Пример объекта бригады. Данные выдуманы, только просмотр.</p>
      <section className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">ЖК «Северный», кв. 45 · 78 м²</p>
        <h2 className="mt-1 text-xl font-semibold">Электромонтаж под ключ</h2>
        <ul className="mt-4 space-y-3">
          {STAGES.map((s) => {
            const st = s.paid >= s.sum ? 'ok' : s.paid > 0 ? 'part' : 'none';
            return (
              <li key={s.name} className="flex items-center gap-3">
                <span className={cn('h-3 w-3 shrink-0 rounded-full', st === 'ok' ? 'bg-ok' : st === 'part' ? 'bg-warn' : 'bg-destructive')} aria-hidden />
                <span className="flex-1">{s.name}</span>
                <span className="text-sm tabular-nums text-muted-foreground">{rub(s.paid)} из {rub(s.sum)}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Задачи на сегодня</h2>
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {TASKS.map((t) => (
            <li key={t.what} className="flex items-center gap-3 px-4 py-3">
              {t.done ? <CheckCircle2 className="h-5 w-5 text-ok" /> : <Circle className="h-5 w-5 text-muted-foreground" />}
              <span className="flex-1">{t.what}</span><span className="text-sm text-muted-foreground">{t.who}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Замеры с объекта</h2>
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {MEASURES.map((m) => (
            <li key={m.name} className="px-4 py-3">
              <p className="flex justify-between gap-3"><span>{m.name}</span><span className="font-semibold tabular-nums">{m.qty}</span></p>
              <p className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-1"><Camera className="h-4 w-4" />фото</span>
                {m.geo ? <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />GPS</span> : null}
                <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{m.at}</span>
              </p>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button onClick={pro}><FileText className="h-4 w-4" />Сформировать КС-2</Button>
        <Button variant="secondary" onClick={pro}>Завести свой объект</Button>
      </div>
      <p className="text-sm text-muted-foreground">Модуль «Объекты» включается в тарифе «Бригада». <Link to="/brigada" className="underline">Подробнее</Link></p>
    </div>
  );
}
