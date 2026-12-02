import { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, FileText, Save } from 'lucide-react';
import type { BoardResult } from '@montazh/calc-core/board';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FavoriteStar } from '@/components/FavoriteStar';
import { db, newId, type SavedBoard } from '@/db/schema';
import { BoardTab, type StoredBoard } from './BoardTab';
import { ToEstimateButton } from '@/components/ToEstimateButton';
import { rowsFromBoard } from '@/features/estimate/model';
import { useOverrides, useRegionK } from '@/stores/estimate';
import { useGate } from '@/features/paywall/useGate';
import { FREE_LIMITS } from '@montazh/shared';
import { lines as linesWord } from '@/lib/utils';

/** /board — черновик (localStorage) + список сохранённых щитов. */
export function BoardScreen() {
  const navigate = useNavigate();
  const boards = useLiveQuery(() => db.boards.orderBy('updatedAt').reverse().toArray(), []);
  const projects = useLiveQuery(() => db.projects.toArray(), []);
  const state = useRef<StoredBoard | null>(null);
  const res = useRef<BoardResult | null>(null);
  const gate = useGate();
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const onState = useCallback((s: StoredBoard, r: BoardResult | null) => { state.current = s; res.current = r; }, []);
  const money = (v: number) => v.toLocaleString('ru-RU');
  const trySave = () => {
    if ((boards?.length ?? 0) < FREE_LIMITS.passports) return save();
    const r = res.current;
    gate('passport', save, r ? `Ваш щит: ${linesWord(r.lines.length)} · ${money(r.priceMin)}–${money(r.priceMax)} ₽` : null);
  };

  const save = async () => {
    if (!state.current) return;
    const now = Date.now();
    const b: SavedBoard = {
      id: newId(),
      projectId: projectId || null,
      title: title.trim() || `Щит ${(boards?.length ?? 0) + 1}`,
      state: state.current,
      passport: { address: projects?.find((p) => p.id === projectId)?.address ?? '', customer: projects?.find((p) => p.id === projectId)?.customer ?? '', date: new Date().toLocaleDateString('ru-RU'), note: '', showQr: true },
      createdAt: now,
      updatedAt: now,
    };
    await db.boards.add(b);
    navigate(`/board/${b.id}/passport`);
  };

  return (
    <div className="space-y-6">
      <TopBar title="Конструктор щита" />
      {boards && boards.length > 0 ? (
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Сохранённые щиты</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {boards.map((b) => (
              <li key={b.id}>
                <Link to={`/board/${b.id}`} className="flex min-h-[56px] items-center gap-3 px-4 py-2 hover:bg-muted/50">
                  <span className="flex-1">
                    <span className="block font-semibold">{b.title}</span>
                    <span className="block text-sm text-muted-foreground">{b.passport.address || 'адрес не указан'} · {new Date(b.updatedAt).toLocaleDateString('ru-RU')}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <BoardTab onStateChange={onState} />
      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 className="font-semibold">Сохранить щит и сделать паспорт</h2>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Название, например «Щит кв. 12»" />
        {projects && projects.length > 0 ? (
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-12 w-full rounded-lg border border-border bg-card px-3">
            <option value="">Без проекта</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        ) : null}
        <Button className="w-full" onClick={trySave}><Save className="h-4 w-4" />Сохранить и открыть паспорт</Button>
      </section>
    </div>
  );
}

/** /board/:id — редактирование сохранённого щита, автосохранение в IndexedDB. */
export function SavedBoardScreen() {
  const { id } = useParams();
  const board = useLiveQuery(() => (id ? db.boards.get(id) : undefined), [id], null);
  const initial = useMemo(() => (board ? (board.state as StoredBoard) : undefined), [board?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const timer = useRef<number>();
  const lastRes = useRef<BoardResult | null>(null);
  const regionK = useRegionK();
  const overrides = useOverrides();
  const onState = useCallback((s: StoredBoard, res: BoardResult | null) => {
    lastRes.current = res;
    if (!id) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { db.boards.update(id, { state: s, updatedAt: Date.now() }); }, 400);
  }, [id]);

  if (board === null) return null;
  if (!board) return <p className="py-8 text-muted-foreground">Щит не найден. <Link className="underline" to="/board">К конструктору</Link></p>;
  return (
    <div className="space-y-4">
      <TopBar title={board.title} back right={<FavoriteStar kind="board" refId={board.id} title={board.title} />} />
      <Link to={`/board/${board.id}/passport`} className="flex h-12 items-center justify-center gap-2 rounded-lg bg-primary font-semibold text-primary-foreground">
        <FileText className="h-5 w-5" />Паспорт щита и ссылка заказчику
      </Link>
      <ToEstimateButton className="w-full" title={`Смета: ${board.title}`} projectId={board.projectId}
        getRows={() => (lastRes.current ? rowsFromBoard(lastRes.current, regionK, overrides) : null)} />
      <BoardTab key={board.id} initial={initial} onStateChange={onState} />
    </div>
  );
}
