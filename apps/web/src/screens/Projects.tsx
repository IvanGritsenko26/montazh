import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { db, FREE_PROJECT_LIMIT, newId, type Project } from '@/db/schema';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGate } from '@/features/paywall/useGate';

export function ProjectsScreen() {
  const projects = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray(), []);
  const [title, setTitle] = useState('');
  const navigate = useNavigate();
  const count = projects?.length ?? 0;
  const gate = useGate();
  const limitReached = count >= FREE_PROJECT_LIMIT;

  const create = async () => {
    const now = Date.now();
    const p: Project = { id: newId(), title: title.trim() || `Объект ${count + 1}`, createdAt: now, updatedAt: now };
    await db.projects.add(p);
    setTitle('');
    navigate(`/projects/${p.id}`);
  };

  return (
    <div>
      <TopBar title="Проекты" back />
      <div className="mb-5 flex gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Название объекта" />
        <Button onClick={() => (limitReached ? gate('project', create, `У вас ${count} проекта`) : create())} className="shrink-0"><Plus className="h-4 w-4" />Создать</Button>
      </div>
      {limitReached ? (
        <p className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm">В бесплатной версии {FREE_PROJECT_LIMIT} проекта. Созданные проекты всегда открываются и выгружаются; больше проектов — в PRO.</p>
      ) : null}
      {projects && projects.length === 0 ? <p className="text-muted-foreground">Пока нет проектов. Создайте первый — например, «Квартира на Ленина, 5».</p> : null}
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card empty:hidden">
        {projects?.map((p) => (
          <li key={p.id}>
            <Link to={`/projects/${p.id}`} className="flex min-h-[60px] items-center gap-3 px-4 py-2 hover:bg-muted/50">
              <span className="flex-1">
                <span className="block font-semibold">{p.title}</span>
                <span className="block text-sm text-muted-foreground">{p.address || 'адрес не указан'} · {new Date(p.updatedAt).toLocaleDateString('ru-RU')}</span>
              </span>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ProjectScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const project = useLiveQuery(() => (id ? db.projects.get(id) : undefined), [id], null);
  const boards = useLiveQuery(() => (id ? db.boards.where('projectId').equals(id).toArray() : []), [id]);
  if (project === undefined) return <Navigate to="/projects" replace />;
  if (project === null) return null;

  const patch = (p: Partial<Project>) => db.projects.update(project.id, { ...p, updatedAt: Date.now() });
  const remove = async () => {
    if (!window.confirm(`Удалить проект «${project.title}»?`)) return;
    await db.notes.where('projectId').equals(project.id).delete();
    await db.projects.delete(project.id);
    navigate('/projects', { replace: true });
  };

  return (
    <div className="space-y-4">
      <TopBar title={project.title} back right={<Button variant="ghost" size="icon" aria-label="Удалить проект" onClick={remove}><Trash2 className="h-5 w-5" /></Button>} />
      <div className="space-y-1.5"><Label htmlFor="p-title">Название</Label><Input id="p-title" defaultValue={project.title} onBlur={(e) => patch({ title: e.target.value.trim() || project.title })} /></div>
      <div className="space-y-1.5"><Label htmlFor="p-addr">Адрес</Label><Input id="p-addr" defaultValue={project.address} onBlur={(e) => patch({ address: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor="p-cust">Заказчик</Label><Input id="p-cust" defaultValue={project.customer} onBlur={(e) => patch({ customer: e.target.value })} /></div>
      <div className="space-y-1.5">
        <Label htmlFor="p-notes">Заметки (группы, длины, что купить)</Label>
        <textarea id="p-notes" defaultValue={project.notes} onBlur={(e) => patch({ notes: e.target.value })} rows={8} className="w-full rounded-lg border border-border bg-card p-3 outline-none focus:ring-2 focus:ring-primary/50" />
      </div>
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Щиты объекта</h2>
        {boards?.map((b) => (
          <Link key={b.id} to={`/board/${b.id}`} className="flex h-12 items-center justify-between rounded-lg border border-border bg-card px-4">{b.title}<ChevronRight className="h-5 w-5 text-muted-foreground" /></Link>
        ))}
        <Link to="/board" className="flex h-12 items-center justify-center gap-2 rounded-lg border border-dashed border-border"><Plus className="h-4 w-4" />Собрать щит для объекта</Link>
      </section>
      <p className="text-xs text-muted-foreground">Сохраняется на телефоне сразу, без сети.</p>
    </div>
  );
}
