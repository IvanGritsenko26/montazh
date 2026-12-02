import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { findCalc } from '@/lib/calcRegistry';
import { TopBar } from '@/components/layout/AppShell';
import { useSettings } from '@/stores/settings';
import { track } from '@/lib/track';
import { FavoriteStar } from '@/components/FavoriteStar';

export function CalcScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const entry = findCalc(id);
  const bump = useSettings((s) => s.bumpCalcRuns);
  const pushRecent = useSettings((s) => s.pushRecent);
  useEffect(() => { if (entry) { bump(); pushRecent(entry.id); track('calc_open', `/calc/${entry.id}`); } }, [entry, bump, pushRecent]);
  if (!entry) return <Navigate to="/calc" replace />;
  const { Component } = entry;
  return (
    <div>
      <TopBar title={entry.title} back right={<FavoriteStar kind="calc" refId={entry.id} title={entry.title} />} />
      <Component onOpenNorm={(anchor) => navigate(`/handbook/${anchor}`)} />
    </div>
  );
}
