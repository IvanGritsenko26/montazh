import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { HomeScreen } from '@/screens/Home';
import { CalcHubScreen } from '@/screens/CalcHub';
import { HandbookCardScreen, HandbookScreen } from '@/screens/Handbook';
import { ProjectScreen, ProjectsScreen } from '@/screens/Projects';
import { MoreScreen } from '@/screens/More';

// Тяжёлые экраны грузятся отдельными чанками; SW прекэширует их все, офлайн это не ломает.
const CalcScreen = lazy(() => import('@/screens/CalcScreen').then((m) => ({ default: m.CalcScreen })));
const BoardScreen = lazy(() => import('@/screens/Board').then((m) => ({ default: m.BoardScreen })));
const S = ({ children }: { children: ReactNode }) => <Suspense fallback={<p className="py-8 text-center text-muted-foreground">Загрузка…</p>}>{children}</Suspense>;

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      // Лендинги /, /shchit, /brigada — шаг 8a; пока корень ведёт на главную приложения.
      { path: '/', element: <Navigate to="/home" replace /> },
      { path: '/home', element: <HomeScreen /> },
      { path: '/calc', element: <CalcHubScreen /> },
      { path: '/calc/:id', element: <S><CalcScreen /></S> },
      { path: '/board', element: <S><BoardScreen /></S> },
      { path: '/handbook', element: <HandbookScreen /> },
      { path: '/handbook/:anchor', element: <HandbookCardScreen /> },
      { path: '/norms', element: <Navigate to="/handbook" replace /> },
      { path: '/projects', element: <ProjectsScreen /> },
      { path: '/projects/:id', element: <ProjectScreen /> },
      { path: '/more', element: <MoreScreen /> },
      { path: '*', element: <Navigate to="/home" replace /> },
    ],
  },
]);
