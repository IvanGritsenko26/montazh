import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSettings } from '@/stores/settings';
import { usePlanStore } from '@/stores/plan';
import { Landing } from './Landing';
import { SEGMENTS, type Segment } from './content';

function isStandalone(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
}

/** Посадка для гостя. Установленное приложение и вернувшийся пользователь сразу попадают на /home. */
export function LandingRoute({ segment }: { segment: Segment }) {
  const onboarded = useSettings((s) => s.onboarded);
  const remember = usePlanStore((s) => s.rememberSource);
  const { search } = useLocation();
  const c = SEGMENTS[segment];
  useEffect(() => {
    document.title = c.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', c.description);
    remember(c.path, new URLSearchParams(search).get('utm_source') ?? undefined);
  }, [c, remember, search]);
  if (segment === 'main' && (isStandalone() || onboarded)) return <Navigate to="/home" replace />;
  return <Landing segment={segment} />;
}
