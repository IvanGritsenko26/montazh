import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { HomeScreen } from '@/screens/Home';
import { CalcHubScreen } from '@/screens/CalcHub';
import { HandbookCardScreen, HandbookScreen } from '@/screens/Handbook';
import { ProjectScreen, ProjectsScreen } from '@/screens/Projects';
import { MoreScreen } from '@/screens/More';
import { FavoritesScreen } from '@/screens/Favorites';
import { ContractorScreen } from '@/screens/Contractor';
import { PublicPassportScreen } from '@/screens/PublicPassport';
import { LandingRoute } from '@/landing/LandingRoute';
import { OnboardingScreen } from '@/screens/Onboarding';
import { OfertaScreen, PrivacyScreen } from '@/screens/Legal';
import { PayScreen } from '@/screens/Pay';
import { LoginScreen } from '@/screens/Login';
import { DemoScreen } from '@/screens/Demo';
import { useSettings } from '@/stores/settings';

/** Любой экран приложения отмечает, что пользователь уже не гость: «/» дальше ведёт на /home. */
function MarkOnboarded() {
  const set = useSettings((s) => s.setOnboarded);
  useEffect(() => { set(); }, [set]);
  return null;
}

// Тяжёлые экраны грузятся отдельными чанками; SW прекэширует их все, офлайн это не ломает.
const CalcScreen = lazy(() => import('@/screens/CalcScreen').then((m) => ({ default: m.CalcScreen })));
const BoardScreen = lazy(() => import('@/screens/Board').then((m) => ({ default: m.BoardScreen })));
const SavedBoardScreen = lazy(() => import('@/screens/Board').then((m) => ({ default: m.SavedBoardScreen })));
const EstimatesScreen = lazy(() => import('@/screens/Estimate').then((m) => ({ default: m.EstimatesScreen })));
const EstimateScreen = lazy(() => import('@/screens/Estimate').then((m) => ({ default: m.EstimateScreen })));
const PricesScreen = lazy(() => import('@/screens/Prices').then((m) => ({ default: m.PricesScreen })));
const PassportScreen = lazy(() => import('@/screens/Passport').then((m) => ({ default: m.PassportScreen })));
const S = ({ children }: { children: ReactNode }) => <Suspense fallback={<p className="py-8 text-center text-muted-foreground">Загрузка…</p>}>{children}</Suspense>;

export const router = createBrowserRouter([
  // Публичный паспорт для заказчика — без нижней панели приложения
  { path: '/p', element: <PublicPassportScreen /> },
  { path: '/', element: <LandingRoute segment="main" /> },
  { path: '/shchit', element: <LandingRoute segment="shchit" /> },
  { path: '/brigada', element: <LandingRoute segment="brigada" /> },
  { path: '/start', element: <OnboardingScreen /> },
  {
    element: <AppShell />,
    children: [
      { path: '/home', element: <><MarkOnboarded /><HomeScreen /></> },
      { path: '/demo', element: <DemoScreen /> },
      { path: '/oferta', element: <OfertaScreen /> },
      { path: '/privacy', element: <PrivacyScreen /> },
      { path: '/pay', element: <PayScreen /> },
      { path: '/login', element: <LoginScreen /> },
      { path: '/calc', element: <CalcHubScreen /> },
      { path: '/calc/:id', element: <S><CalcScreen /></S> },
      { path: '/board', element: <S><BoardScreen /></S> },
      { path: '/board/:id', element: <S><SavedBoardScreen /></S> },
      { path: '/board/:id/passport', element: <S><PassportScreen /></S> },
      { path: '/favorites', element: <FavoritesScreen /> },
      { path: '/estimate', element: <S><EstimatesScreen /></S> },
      { path: '/estimate/:id', element: <S><EstimateScreen /></S> },
      { path: '/settings/prices', element: <S><PricesScreen /></S> },
      { path: '/settings/contractor', element: <ContractorScreen /> },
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
