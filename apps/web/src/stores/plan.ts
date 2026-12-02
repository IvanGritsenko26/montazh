/**
 * Тариф на устройстве. До фазы 2 (сервер) триал PRO — локальный флаг на 7 дней,
 * один раз на устройство. После входа тариф подтверждается сервером.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { TRIAL_DAYS, type PlanId } from '@montazh/shared';

const DAY = 24 * 3600 * 1000;

interface PlanState {
  /** Оплаченный тариф (из сервера после оплаты) */
  paid: PlanId;
  paidUntil: number | null;
  trialPlan: Exclude<PlanId, 'free'> | null;
  trialUntil: number | null;
  trialUsed: boolean;
  /** Откуда пришёл пользователь: посадка и utm (тексты пейволла совпадают с оффером) */
  firstSource: { route: string; utm?: string; at: number } | null;
  startTrial: (plan: Exclude<PlanId, 'free'>) => boolean;
  setPaid: (plan: PlanId, until: number | null) => void;
  rememberSource: (route: string, utm?: string) => void;
}

export const usePlanStore = create<PlanState>()(
  persist(
    (set, get) => ({
      paid: 'free', paidUntil: null, trialPlan: null, trialUntil: null, trialUsed: false, firstSource: null,
      startTrial: (plan) => {
        if (get().trialUsed) return false;
        set({ trialPlan: plan, trialUntil: Date.now() + TRIAL_DAYS[plan] * DAY, trialUsed: true });
        return true;
      },
      setPaid: (paid, paidUntil) => set({ paid, paidUntil }),
      rememberSource: (route, utm) => { if (!get().firstSource) set({ firstSource: { route, utm, at: Date.now() } }); },
    }),
    { name: 'montazh-plan' },
  ),
);

export interface PlanInfo { plan: PlanId; isPro: boolean; trial: boolean; daysLeft: number | null }

export function planInfo(s: Pick<PlanState, 'paid' | 'paidUntil' | 'trialPlan' | 'trialUntil'>, now = Date.now()): PlanInfo {
  const paidActive = s.paid !== 'free' && (s.paidUntil === null || s.paidUntil > now);
  if (paidActive) return { plan: s.paid, isPro: true, trial: false, daysLeft: s.paidUntil ? Math.ceil((s.paidUntil - now) / DAY) : null };
  if (s.trialPlan && s.trialUntil && s.trialUntil > now) return { plan: s.trialPlan, isPro: true, trial: true, daysLeft: Math.ceil((s.trialUntil - now) / DAY) };
  return { plan: 'free', isPro: false, trial: false, daysLeft: null };
}

export function usePlan(): PlanInfo {
  const s = usePlanStore();
  return planInfo(s);
}
