import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookOpen, Calculator, Home, LayoutGrid, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { OfflineBadge } from './OfflineBadge';
import { UpdateToast } from './UpdateToast';
import { InstallPrompt } from './InstallPrompt';
import { TAGLINE } from '@/landing/content';
import { PaywallSheet } from '@/features/paywall/PaywallSheet';
import { useAccountSync, usePlatformBackButton } from '@/features/sync/useSync';

const TABS = [
  { to: '/home', label: 'Главная', icon: Home },
  { to: '/calc', label: 'Расчёты', icon: Calculator },
  { to: '/board', label: 'Щит', icon: LayoutGrid },
  { to: '/handbook', label: 'Справочник', icon: BookOpen },
  { to: '/more', label: 'Ещё', icon: MoreHorizontal },
];

export function AppShell() {
  const { pathname } = useLocation();
  useAccountSync();
  usePlatformBackButton();
  return (
    <div className="min-h-dvh lg:flex">
      {/* Боковое меню на ширине ≥ 1024 px */}
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-r border-border bg-card p-4 lg:flex">
        <div className="mb-4">
          <p className="font-display text-2xl font-semibold uppercase leading-none tracking-wide">Монтаж</p>
          <p className="mt-1 text-xs text-muted-foreground">{TAGLINE}</p>
        </div>
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => cn('flex h-12 items-center gap-3 rounded-lg px-3', isActive ? 'bg-primary text-primary-foreground font-semibold' : 'hover:bg-muted')}>
            <t.icon className="h-5 w-5" strokeWidth={1.75} />
            {t.label}
          </NavLink>
        ))}
        <div className="mt-auto"><OfflineBadge /></div>
      </aside>
      <div className="min-w-0 flex-1">
        <main key={pathname} className="mx-auto w-full max-w-4xl px-4 pb-28 pt-4 lg:pb-10">
          <Outlet />
        </main>
      </div>
      <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur lg:hidden" aria-label="Основная навигация">
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {TABS.map((t) => (
            <li key={t.to}>
              <NavLink to={t.to} className={({ isActive }) => cn('flex h-16 flex-col items-center justify-center gap-1 text-[11px]', isActive ? 'text-foreground font-semibold' : 'text-muted-foreground')}>
                {({ isActive }) => (
                  <>
                    <span className={cn('flex h-7 w-12 items-center justify-center rounded-full', isActive && 'bg-primary text-primary-foreground')}>
                      <t.icon className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    {t.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <UpdateToast />
      <InstallPrompt />
      <PaywallSheet />
    </div>
  );
}

export function TopBar({ title, back, right }: { title: string; back?: boolean; right?: React.ReactNode }) {
  return (
    <header className="mb-4 flex items-center gap-2">
      {back ? (
        <button type="button" onClick={() => history.length > 1 ? history.back() : (location.href = '/home')} className="-ml-2 flex h-12 w-12 items-center justify-center rounded-lg hover:bg-muted" aria-label="Назад">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.75}><path d="M15 18l-6-6 6-6" /></svg>
        </button>
      ) : null}
      <h1 className="min-w-0 flex-1 truncate font-display text-[28px] font-semibold leading-tight">{title}</h1>
      {right}
    </header>
  );
}
