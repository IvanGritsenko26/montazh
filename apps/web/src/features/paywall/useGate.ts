import { useCallback } from 'react';
import { usePlan } from '@/stores/plan';
import { usePaywall, type PaywallTrigger } from './paywall';

/** Выполняет платное действие сразу для PRO, иначе открывает шторку и продолжает после триала. */
export function useGate() {
  const { isPro } = usePlan();
  const show = usePaywall((s) => s.show);
  return useCallback(
    (trigger: PaywallTrigger, action: () => void, context?: string | null) => {
      if (isPro) action();
      else show(trigger, context ?? null, action);
    },
    [isPro, show],
  );
}
