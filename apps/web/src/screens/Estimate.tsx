import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Download, Plus, Printer, Settings2, Share2, Trash2 } from 'lucide-react';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { db, newId, type Estimate } from '@/db/schema';
import { newRow, rowSum, TAX_LABEL, toCsv, totals, type EstimateRow, type RowKind, type TaxMode } from '@/features/estimate/model';
import { ratePrice, SURCHARGES, WORK_RATES, MATERIAL_PRESETS, PRICE_BOOK_DATE } from '@/features/estimate/priceBook';
import { shareOrCopy } from '@/features/share/share';
import { useOverrides, useRegionK } from '@/stores/estimate';
import { contractorLine, useContractor } from '@/stores/contractor';
import { cn, parseNum } from '@/lib/utils';
import { track } from '@/lib/track';
import { useGate } from '@/features/paywall/useGate';

export const rub = (v: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(v) + ' ₽';

export function EstimatesScreen() {
  const list = useLiveQuery(() => db.estimates.orderBy('updatedAt').reverse().toArray(), []);
  const navigate = useNavigate();
  const gate = useGate();
  const create = async () => {
    const now = Date.now();
    const e: Estimate = { id: newId(), projectId: null, title: `Смета ${(list?.length ?? 0) + 1}`, rows: [], surcharges: [], tax: 'none', createdAt: now, updatedAt: now };
    await db.estimates.add(e);
    navigate(`/estimate/${e.id}`);
  };
  return (
    <div>
      <TopBar title="Сметы" right={<Link to="/settings/prices" aria-label="Мои расценки" className="flex h-12 w-12 items-center justify-center rounded-lg hover:bg-muted"><Settings2 className="h-6 w-6" strokeWidth={1.75} /></Link>} />
      <p className="mb-4 text-muted-foreground">Смета собирается из расчёта: в щите, «Приборе → решении» и «Нагрузке линии» есть кнопка «В смету». Можно начать и с пустой.</p>
      <Button className="mb-4 w-full" onClick={() => gate('estimate', create)}><Plus className="h-4 w-4" />Новая смета</Button>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card empty:hidden">
        {list?.map((e) => {
          const t = totals(e.rows, e.surcharges, e.tax);
          return (
            <li key={e.id}>
              <Link to={`/estimate/${e.id}`} className="flex min-h-[60px] items-center gap-3 px-4 py-2 hover:bg-muted/50">
                <span className="flex-1">
                  <span className="block font-semibold">{e.title}</span>
                  <span className="block text-sm text-muted-foreground">{e.rows.length} строк · {new Date(e.updatedAt).toLocaleDateString('ru-RU')}</span>
                </span>
                <span className="font-semibold tabular-nums">{rub(t.total)}</span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function EstimateScreen() {
  const { id } = useParams();
  const est = useLiveQuery(() => (id ? db.estimates.get(id) : undefined), [id], null);
  if (est === null) return null;
  if (!est) return <p className="py-8 text-muted-foreground">Смета не найдена. <Link to="/estimate" className="underline">К сметам</Link></p>;
  return <EstimateEditor est={est} />;
}

function RowEditor({ row, onChange, onDelete }: { row: EstimateRow; onChange: (p: Partial<EstimateRow>) => void; onDelete: () => void }) {
  const cls = 'h-12 w-full rounded-lg border border-border bg-background px-3 outline-none focus:ring-2 focus:ring-primary/50';
  return (
    <li className="space-y-2 rounded-lg border border-border bg-card p-3">
      <div className="flex gap-2">
        <input className={cls} value={row.name} placeholder="Наименование" onChange={(e) => onChange({ name: e.target.value })} aria-label="Наименование" />
        <button type="button" aria-label="Удалить строку" onClick={onDelete} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><Trash2 className="h-5 w-5" /></button>
      </div>
      <div className="grid grid-cols-[1fr_84px_1fr] gap-x-2 gap-y-0.5 text-xs text-muted-foreground"><span>Кол-во</span><span>Ед.</span><span>Цена, ₽</span></div>
      <div className="grid grid-cols-[1fr_84px_1fr] gap-2">
        <input className={cls + ' tabular-nums'} inputMode="decimal" defaultValue={String(row.qty).replace('.', ',')} onBlur={(e) => onChange({ qty: parseNum(e.target.value, 0) })} aria-label="Количество" />
        <input className={cls + ' px-2 text-center'} value={row.unit} onChange={(e) => onChange({ unit: e.target.value })} aria-label="Единица" />
        <input className={cls + ' tabular-nums'} inputMode="decimal" defaultValue={String(row.price).replace('.', ',')} onBlur={(e) => onChange({ price: parseNum(e.target.value, 0) })} aria-label="Цена, ₽" />
      </div>
      <p className="flex justify-between text-sm text-muted-foreground"><span className="truncate">{row.note}</span><span className="font-semibold text-foreground tabular-nums">{rub(rowSum(row))}</span></p>
    </li>
  );
}

function EstimateEditor({ est }: { est: Estimate }) {
  const [tab, setTab] = useState<RowKind>('material');
  const [msg, setMsg] = useState<string | null>(null);
  const regionK = useRegionK();
  const overrides = useOverrides();
  const contractor = useContractor();
  const navigate = useNavigate();
  const gate = useGate();
  const t = useMemo(() => totals(est.rows, est.surcharges, est.tax), [est]);
  const save = (patch: Partial<Estimate>) => db.estimates.update(est.id, { ...patch, updatedAt: Date.now() });
  const setRows = (rows: EstimateRow[]) => save({ rows });
  const visible = est.rows.filter((r) => r.kind === tab);

  const addRate = (rateId: string) => {
    const rate = WORK_RATES.find((w) => w.id === rateId);
    if (rate) setRows([...est.rows, newRow('work', { name: rate.name, unit: rate.unit, price: ratePrice(rate, regionK, overrides) })]);
  };
  const addMaterial = (pid: string) => {
    const m = MATERIAL_PRESETS.find((x) => x.id === pid);
    if (m) setRows([...est.rows, newRow('material', { name: m.name, unit: m.unit, price: m.price })]);
  };
  const toggleSurcharge = (sid: string) => {
    const has = est.surcharges.some((s) => s.id === sid);
    const base = SURCHARGES.find((s) => s.id === sid)!;
    save({ surcharges: has ? est.surcharges.filter((s) => s.id !== sid) : [...est.surcharges, { ...base }] });
  };
  const csv = () => {
    const url = URL.createObjectURL(new Blob([toCsv(est.rows, t, est.tax)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `smeta-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    track('estimate_csv');
  };
  const share = async () => {
    const lines = est.rows.map((r) => `• ${r.name} — ${String(r.qty).replace('.', ',')} ${r.unit} × ${rub(r.price)} = ${rub(rowSum(r))}`);
    const text = [`Смета: ${est.title}`, contractorLine(contractor), '', ...lines, '', `Итого: ${rub(t.total)}`].filter((x) => x !== undefined).join('\n');
    const r = await shareOrCopy({ title: est.title, text });
    setMsg(r === 'copied' ? 'Текст сметы скопирован' : null);
  };
  const remove = async () => {
    if (!window.confirm(`Удалить смету «${est.title}»?`)) return;
    await db.estimates.delete(est.id);
    navigate('/estimate', { replace: true });
  };

  return (
    <>
      <div className="space-y-4 pb-24 print:hidden">
        <TopBar title="Смета" back right={<Button variant="ghost" size="icon" aria-label="Удалить смету" onClick={remove}><Trash2 className="h-5 w-5" /></Button>} />
        <input defaultValue={est.title} onBlur={(e) => save({ title: e.target.value.trim() || est.title })} className="h-12 w-full rounded-lg border border-border bg-card px-3 text-lg font-semibold" aria-label="Название сметы" />
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="tablist">
          {(['material', 'work'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('h-11 rounded-md font-medium', tab === k ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
              {k === 'material' ? 'Материалы' : 'Работы'} · {est.rows.filter((r) => r.kind === k).length}
            </button>
          ))}
        </div>
        <ul className="space-y-2">
          {visible.map((r) => (
            <RowEditor key={r.id} row={r}
              onChange={(p) => setRows(est.rows.map((x) => (x.id === r.id ? { ...x, ...p } : x)))}
              onDelete={() => setRows(est.rows.filter((x) => x.id !== r.id))} />
          ))}
        </ul>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select value="" onChange={(e) => (tab === 'work' ? addRate(e.target.value) : addMaterial(e.target.value))} className="h-12 flex-1 rounded-lg border border-border bg-card px-3" aria-label="Добавить из справочника">
            <option value="">{tab === 'work' ? '+ Работа из расценок' : '+ Материал из списка'}</option>
            {tab === 'work'
              ? [...new Set(WORK_RATES.map((w) => w.group))].map((g) => (
                  <optgroup key={g} label={g}>
                    {WORK_RATES.filter((w) => w.group === g).map((w) => <option key={w.id} value={w.id}>{w.name} — {ratePrice(w, regionK, overrides)} ₽/{w.unit}</option>)}
                  </optgroup>
                ))
              : MATERIAL_PRESETS.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.price} ₽/{m.unit}</option>)}
          </select>
          <Button variant="secondary" onClick={() => setRows([...est.rows, newRow(tab)])}><Plus className="h-4 w-4" />Своя строка</Button>
        </div>
        {tab === 'work' ? (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Надбавки к работам</h2>
            {SURCHARGES.map((s) => {
              const cur = est.surcharges.find((x) => x.id === s.id);
              return (
                <div key={s.id} className="flex min-h-12 items-center gap-3">
                  <input id={`s-${s.id}`} type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={!!cur} onChange={() => toggleSurcharge(s.id)} />
                  <label htmlFor={`s-${s.id}`} className="flex-1">{s.label}</label>
                  {cur ? (
                    <input className="h-11 w-20 rounded-lg border border-border bg-background px-2 text-right" inputMode="decimal" defaultValue={cur.percent}
                      onBlur={(e) => save({ surcharges: est.surcharges.map((x) => (x.id === s.id ? { ...x, percent: parseNum(e.target.value, s.percent) } : x)) })} aria-label="Процент" />
                  ) : <span className="w-20 text-right text-muted-foreground">{s.percent} %</span>}
                </div>
              );
            })}
          </section>
        ) : null}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Налог</h2>
          <select value={est.tax} onChange={(e) => save({ tax: e.target.value as TaxMode })} className="h-12 w-full rounded-lg border border-border bg-card px-3">
            {(Object.keys(TAX_LABEL) as TaxMode[]).map((k) => <option key={k} value={k}>{TAX_LABEL[k]}</option>)}
          </select>
        </section>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="secondary" onClick={() => gate('pdf', () => { track('pdf_exported', 'estimate'); window.print(); })}><Printer className="h-4 w-4" />PDF</Button>
          <Button variant="secondary" onClick={() => gate('pdf', csv)}><Download className="h-4 w-4" />CSV</Button>
          <Button variant="secondary" onClick={share}><Share2 className="h-4 w-4" />Отправить</Button>
        </div>
        {msg ? <p className="text-sm" role="status">{msg}</p> : null}
        <p className="text-xs text-muted-foreground">Стартовые расценки — ориентир на {PRICE_BOOK_DATE}, проверьте под свой регион. <Link to="/settings/prices" className="underline">Мои расценки</Link></p>
      </div>
      <div className="no-print fixed inset-x-0 bottom-16 z-30 border-t border-border bg-card/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-60">
        <div className="mx-auto flex max-w-4xl items-baseline justify-between gap-3">
          <span className="text-sm text-muted-foreground">Материалы {rub(t.materials)} · Работы {rub(t.works + t.surcharge)}{t.tax ? ` · налог ${rub(t.tax)}` : ''}</span>
          <span className="whitespace-nowrap font-display text-2xl font-semibold tabular-nums">{rub(t.total)}</span>
        </div>
      </div>
      <EstimateSheet est={est} />
    </>
  );
}

/** Печатная форма сметы: шапка исполнителя, без названия приложения. */
function EstimateSheet({ est }: { est: Estimate }) {
  const c = useContractor();
  const t = totals(est.rows, est.surcharges, est.tax);
  const cell: React.CSSProperties = { border: '1px solid #cbd5e1', padding: '4px 6px', verticalAlign: 'top' };
  const section = (kind: RowKind, title: string) => {
    const rows = est.rows.filter((r) => r.kind === kind);
    if (!rows.length) return null;
    return (
      <>
        <tr><td colSpan={6} style={{ ...cell, background: '#f1f5f9', fontWeight: 700 }}>{title}</td></tr>
        {rows.map((r, i) => (
          <tr key={r.id}>
            <td style={cell}>{i + 1}</td><td style={cell}>{r.name}</td><td style={cell}>{r.unit}</td>
            <td style={{ ...cell, textAlign: 'right' }}>{String(r.qty).replace('.', ',')}</td>
            <td style={{ ...cell, textAlign: 'right' }}>{rub(r.price)}</td>
            <td style={{ ...cell, textAlign: 'right' }}>{rub(rowSum(r))}</td>
          </tr>
        ))}
      </>
    );
  };
  return (
    <div className="hidden bg-white text-[12px] text-slate-900 print:block">
      {c.logo ? <img src={c.logo} alt="" style={{ maxHeight: 40 }} /> : null}
      <p style={{ margin: 0, color: '#475569' }}>{contractorLine(c)}</p>
      <h1 style={{ fontSize: 18, fontWeight: 700, margin: '8px 0 2px' }}>Смета: {est.title}</h1>
      <p style={{ margin: '0 0 10px', color: '#475569' }}>{new Date().toLocaleDateString('ru-RU')}</p>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ textAlign: 'left' }}>{['№', 'Наименование', 'Ед.', 'Кол-во', 'Цена', 'Сумма'].map((h) => <th key={h} style={cell}>{h}</th>)}</tr></thead>
        <tbody>
          {section('material', 'Материалы')}
          {section('work', 'Работы')}
        </tbody>
      </table>
      <table style={{ marginLeft: 'auto', marginTop: 10, borderCollapse: 'collapse' }}>
        <tbody>
          {[
            ['Итого материалы', t.materials],
            ['Итого работы', t.works],
            ...(t.surcharge ? [[`Надбавки (${est.surcharges.map((s) => `${s.label.toLowerCase()} ${s.percent} %`).join(', ')})`, t.surcharge]] : []),
            ...(t.tax ? [[TAX_LABEL[est.tax], t.tax]] : []),
            ['Итого по смете', t.total],
          ].map(([k, v]) => <tr key={String(k)}><td style={{ padding: '2px 12px' }}>{k}</td><td style={{ padding: '2px 0', textAlign: 'right', fontWeight: 700 }}>{rub(Number(v))}</td></tr>)}
        </tbody>
      </table>
      <div style={{ display: 'flex', gap: 32, marginTop: 28 }}>
        <span>Исполнитель ____________________</span><span>Заказчик ____________________</span>
      </div>
    </div>
  );
}
