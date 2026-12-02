import { create } from 'zustand';
import { track } from '@/lib/track';

/** Платное действие, по которому открылась шторка: от него зависит заголовок. */
export type PaywallTrigger = 'estimate' | 'passport' | 'project' | 'pdf' | 'sync' | 'brigada';

export const PAYWALL_TITLE: Record<PaywallTrigger, string> = {
  estimate: 'Смета из расчёта за минуту, с вашими ценами',
  passport: 'Сохраните щит и отдайте заказчику паспорт',
  project: 'Все объекты в одном месте, без лимита',
  pdf: 'PDF заказчику с вашей шапкой',
  sync: 'Ваши проекты на всех устройствах',
  brigada: 'Объекты бригады в одном телефоне',
};

interface PaywallState {
  open: boolean;
  trigger: PaywallTrigger;
  /** Карточка расчёта пользователя: «Ваш щит: 6 линий · 11 252–23 630 ₽» */
  context: string | null;
  /** Что сделать после включения PRO (продолжить действие) */
  onUnlock: (() => void) | null;
  show: (trigger: PaywallTrigger, context?: string | null, onUnlock?: () => void) => void;
  close: () => void;
}

export const usePaywall = create<PaywallState>((set) => ({
  open: false, trigger: 'estimate', context: null, onUnlock: null,
  show: (trigger, context = null, onUnlock) => { track('paywall_shown', trigger); set({ open: true, trigger, context, onUnlock: onUnlock ?? null }); },
  close: () => set({ open: false, onUnlock: null }),
}));
