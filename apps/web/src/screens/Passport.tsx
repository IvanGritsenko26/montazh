import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, Printer, Share2 } from 'lucide-react';
import { planBoard } from '@montazh/calc-core/board';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PassportSheet } from '@/components/PassportSheet';
import { db, type SavedBoard } from '@/db/schema';
import { useContractor } from '@/stores/contractor';
import { contractorForPassport, LONG_LINK_CHARS, linesFromResult, passportUrl, type PassportData } from '@/features/share/passport';
import { shareOrCopy } from '@/features/share/share';
import { track } from '@/lib/track';
import type { StoredBoard } from './BoardTab';

export function PassportScreen() {
  const { id } = useParams();
  const board = useLiveQuery(() => (id ? db.boards.get(id) : undefined), [id], null);
  if (board === null) return null;
  if (!board) return <p className="py-8 text-muted-foreground">Щит не найден. <Link className="underline" to="/board">К конструктору</Link></p>;
  return <PassportEditor board={board} />;
}

function PassportEditor({ board }: { board: SavedBoard }) {
  const contractor = useContractor();
  const [msg, setMsg] = useState<string | null>(null);
  const pp = board.passport;
  const setPp = (patch: Partial<SavedBoard['passport']>) => db.boards.update(board.id, { passport: { ...pp, ...patch }, updatedAt: Date.now() });

  const data = useMemo<PassportData | null>(() => {
    const s = board.state as StoredBoard;
    try {
      const res = planBoard({
        groups: s.groups,
        inputPhases: s.inputPhases === '3' ? 3 : 1,
        supplyKw: s.supplyKw.trim() === '' ? null : Number(s.supplyKw.replace(',', '.')) || null,
        fireRcd: s.fireRcd,
        priceTier: s.tier,
      });
      const main = res.recommendedInA ? `, вводной ${res.recommendedInA} А` : '';
      return {
        v: 1, title: board.title, address: pp.address, customer: pp.customer, date: pp.date, note: pp.note,
        by: contractorForPassport(contractor),
        input: `${s.inputPhases === '3' ? '3ф 400 В' : '1ф 230 В'}${main}${s.fireRcd ? ', противопожарное УЗО 300 мА' : ''}`,
        lines: linesFromResult(res),
      };
    } catch {
      return null;
    }
  }, [board, pp, contractor]);

  if (!data) return <p>Не удалось рассчитать щит. Откройте его в конструкторе.</p>;
  const url = passportUrl(data);
  const share = async () => {
    const r = await shareOrCopy({ title: `Паспорт щита — ${data.title}`, text: 'Паспорт электрощита: схема линий, автоматы и кабели', url });
    track('share_passport');
    setMsg(r === 'copied' ? 'Ссылка скопирована' : r === 'failed' ? 'Не удалось поделиться — скопируйте адрес вручную' : null);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMsg('Ссылка скопирована'); } catch { setMsg('Не удалось скопировать'); }
  };

  return (
    <div className="space-y-5">
      <div className="no-print space-y-4">
        <TopBar title="Паспорт щита" back />
        {!contractor.name ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm">Добавьте свою шапку — имя и телефон попадут в паспорт и смету. <Link to="/settings/contractor" className="font-semibold underline">Заполнить</Link></p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="pa">Адрес объекта</Label><Input id="pa" defaultValue={pp.address} onBlur={(e) => setPp({ address: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="pc">Заказчик</Label><Input id="pc" defaultValue={pp.customer} onBlur={(e) => setPp({ customer: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="pd">Дата монтажа</Label><Input id="pd" defaultValue={pp.date} onBlur={(e) => setPp({ date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="pn">Примечание</Label><Input id="pn" defaultValue={pp.note} onBlur={(e) => setPp({ note: e.target.value })} /></div>
        </div>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={pp.showQr} onChange={(e) => setPp({ showQr: e.target.checked })} />
          QR-код на паспорте (наклейте на дверцу щита)
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button onClick={() => { track('print_passport'); window.print(); }}><Printer className="h-4 w-4" />Печать / PDF</Button>
          <Button variant="secondary" onClick={share}><Share2 className="h-4 w-4" />Отправить заказчику</Button>
          <Button variant="secondary" onClick={copy}><Copy className="h-4 w-4" />Копировать ссылку</Button>
        </div>
        {url.length > LONG_LINK_CHARS ? <p className="text-sm text-muted-foreground">Ссылка длинная ({url.length} символов): некоторые мессенджеры могут её обрезать. Надёжнее отправить PDF.</p> : null}
        {msg ? <p className="text-sm" role="status">{msg}</p> : null}
      </div>
      <PassportSheet data={data} qrUrl={pp.showQr ? url : undefined} logo={contractor.logo || undefined} />
    </div>
  );
}
