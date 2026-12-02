/**
 * Онбординг по воронке Табунова: задача → живая ценность → результат.
 * Пейволл только по платному действию после результата. Ни одного лишнего поля.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Cable, LayoutGrid, Minus, Plus, Users } from 'lucide-react';
import { BOARD_GROUP_PRESETS } from '@montazh/norms-data/board';
import { planBoard, type BoardGroupInput } from '@montazh/calc-core/board';
import { FREE_LIMITS } from '@montazh/shared';
import { Button } from '@/components/ui/button';
import { db, newId } from '@/db/schema';
import { useSettings } from '@/stores/settings';
import { useGate } from '@/features/paywall/useGate';
import { cn, lines as linesWord } from '@/lib/utils';
import { track } from '@/lib/track';

const CHIPS = ['light', 'sockets', 'hob', 'water-heater', 'aircon', 'washing', 'dishwasher', 'bathroom'] as const;
const rub = (n: number) => n.toLocaleString('ru-RU');

function group(presetId: string, count: number, i: number): BoardGroupInput {
  const p = BOARD_GROUP_PRESETS.find((x) => x.id === presetId)!;
  return { id: `o${i}`, presetId, count, powerKw: p.powerKw, lengthM: 15, phases: p.phases, cosPhi: p.cosPhi, wet: !!p.wet, motor: !!p.motor, rcdMode: 'auto', rcbo: false };
}

export function OnboardingScreen() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [counts, setCounts] = useState<Record<string, number>>({ light: 1, sockets: 2 });
  const setOnboarded = useSettings((s) => s.setOnboarded);
  const navigate = useNavigate();
  const gate = useGate();

  const groups = useMemo(() => Object.entries(counts).filter(([, n]) => n > 0).map(([id, n], i) => group(id, n, i)), [counts]);
  const res = useMemo(() => (groups.length ? planBoard({ groups, inputPhases: 1, supplyKw: null, fireRcd: true, priceTier: 'budget' }) : null), [groups]);

  const pick = (task: 'board' | 'cable' | 'norm' | 'brigada') => {
    track('onb_task_selected', task);
    setOnboarded();
    if (task === 'board') setStep(2);
    if (task === 'cable') navigate('/calc/cable');
    if (task === 'norm') navigate('/handbook');
    if (task === 'brigada') navigate('/demo');
  };
  const state = () => ({ groups, inputPhases: '1' as const, supplyKw: '', fireRcd: true, tier: 'budget' as const });
  const savePassport = async () => {
    const count = await db.boards.count();
    const doSave = async () => {
      const now = Date.now();
      const id = newId();
      await db.boards.add({ id, projectId: null, title: 'Мой щит', state: state(), passport: { address: '', customer: '', date: new Date().toLocaleDateString('ru-RU'), note: '', showQr: true }, createdAt: now, updatedAt: now });
      navigate(`/board/${id}/passport`);
    };
    if (count < FREE_LIMITS.passports) await doSave();
    else gate('passport', doSave, res ? `Ваш щит: ${linesWord(res.lines.length)} · ${rub(res.priceMin)}–${rub(res.priceMax)} ₽` : null);
  };
  const openInBoard = () => {
    try { localStorage.setItem('montazh-board-v1', JSON.stringify(state())); } catch { /* без хранилища откроется пример */ }
    navigate('/board');
  };

  const Progress = () => (
    <div className="mb-6 flex items-center gap-3">
      {step > 1 ? <button type="button" aria-label="Назад" onClick={() => setStep((s) => (s - 1) as 1 | 2)} className="-ml-2 flex h-12 w-12 items-center justify-center rounded-lg hover:bg-muted"><ArrowLeft className="h-5 w-5" /></button> : null}
      <span className="text-sm text-muted-foreground">Шаг {step} из 3</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${(step / 3) * 100}%` }} /></div>
      <Link to="/home" onClick={setOnboarded} className="text-sm text-muted-foreground">Пропустить</Link>
    </div>
  );

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-10 pt-4">
      <Progress />
      {step === 1 ? (
        <>
          <h1 className="font-display text-[28px] font-semibold leading-tight">Что нужно сделать?</h1>
          <div className="mt-5 grid gap-3">
            {([
              ['board', 'Собрать щит и закупку', 'Автоматы, УЗО, кабель и цена за минуту', LayoutGrid],
              ['cable', 'Посчитать кабель и автомат', 'Сечение по ПУЭ за 10 секунд', Cable],
              ['norm', 'Проверить норму ПУЭ', 'Поиск по пунктам: «узо», «7.1.79»', BookOpen],
              ['brigada', 'Вести объекты бригады', 'Замеры, материалы, оплаты, КС-2', Users],
            ] as const).map(([id, t, d, Icon]) => (
              <button key={id} type="button" onClick={() => pick(id)} className="flex min-h-[76px] items-center gap-4 rounded-xl border border-border bg-card px-4 text-left transition hover:border-primary">
                <Icon className="h-7 w-7 shrink-0 text-primary" strokeWidth={1.75} />
                <span><span className="block text-[17px] font-semibold">{t}</span><span className="block text-sm text-muted-foreground">{d}</span></span>
              </button>
            ))}
          </div>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <h1 className="font-display text-[28px] font-semibold leading-tight">Соберите щит за минуту</h1>
          <p className="mt-2 text-muted-foreground">Отметьте группы квартиры — расчёт идёт сразу.</p>
          <ul className="mt-5 space-y-2">
            {CHIPS.map((id) => {
              const p = BOARD_GROUP_PRESETS.find((x) => x.id === id)!;
              const n = counts[id] ?? 0;
              return (
                <li key={id} className={cn('flex min-h-14 items-center gap-3 rounded-xl border px-4', n ? 'border-primary bg-primary/5' : 'border-border bg-card')}>
                  <span className="flex-1 font-medium">{p.title}</span>
                  <button type="button" aria-label={`Меньше: ${p.title}`} onClick={() => setCounts((c) => ({ ...c, [id]: Math.max(0, n - 1) }))} className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted"><Minus className="h-4 w-4" /></button>
                  <span className="w-6 text-center font-semibold tabular-nums">{n}</span>
                  <button type="button" aria-label={`Больше: ${p.title}`} onClick={() => { setCounts((c) => ({ ...c, [id]: n + 1 })); track('onb_board_built'); }} className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted"><Plus className="h-4 w-4" /></button>
                </li>
              );
            })}
          </ul>
          <div className="sticky bottom-0 -mx-4 mt-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
            <p className="mb-2 flex justify-between text-sm"><span>{res ? linesWord(res.lines.length) : 'Выберите группы'}</span>{res ? <span className="font-semibold tabular-nums">{rub(res.priceMin)} — {rub(res.priceMax)} ₽</span> : null}</p>
            <Button size="lg" className="w-full" disabled={!res} onClick={() => { setStep(3); track('onb_result_seen'); }}>Показать щит</Button>
          </div>
        </>
      ) : null}
      {step === 3 && res ? (
        <>
          <h1 className="font-display text-[28px] font-semibold leading-tight">Ваш щит собран</h1>
          <p className="mt-2 text-muted-foreground">Вводной {res.recommendedInA ?? '—'} А · противопожарное УЗО 300 мА · бокс на {res.boxModules ?? '—'} модулей</p>
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {res.lines.map((l, i) => (
              <li key={i} className="px-4 py-3">
                <p className="font-medium">{l.title}</p>
                <p className="text-sm text-muted-foreground">{l.cableBrand} · автомат {l.curve}{l.breakerA}{l.rcdMa ? ` · УЗО ${l.rcdMa} мА ${l.rcdType}` : ''}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between rounded-xl bg-muted px-4 py-3 font-semibold"><span>Закупка</span><span className="tabular-nums">{rub(res.priceMin)} — {rub(res.priceMax)} ₽</span></p>
          <h2 className="mt-6 font-semibold">Что дальше</h2>
          <div className="mt-2 grid gap-2">
            <Button size="lg" onClick={savePassport}>Сохранить и сделать паспорт заказчику</Button>
            <Button variant="secondary" onClick={openInBoard}>Открыть в конструкторе: длины, DIN-рейка, спецификация</Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
