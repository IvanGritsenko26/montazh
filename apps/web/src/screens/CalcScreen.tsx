import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { findCalc } from '@/lib/calcRegistry';
import { TopBar } from '@/components/layout/AppShell';
import { useSettings } from '@/stores/settings';
import { track } from '@/lib/track';

export function CalcScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const entry = findCalc(id);
  const bump = useSettings((s) => s.bumpCalcRuns);
  useEffect(() => { if (entry) { bump(); track('calc_open', `/calc/${entry.id}`); } }, [entry, bump]);
  if (!entry) return <Navigate to="/calc" replace />;
  const { Component } = entry;
  return (
    <div>
      <TopBar title={entry.title} back />
      <Component onOpenNorm={(anchor) => navigate(`/handbook/${anchor}`)} />
    </div>
  );
}
