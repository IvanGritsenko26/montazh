/**
 * Аккаунт на сервере. Вход нужен только для оплаты и синхронизации —
 * калькуляторы, щит и справочник работают без него.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PlanId } from '@montazh/shared';
import { api, ApiError } from '@/lib/api';
import { usePlanStore } from './plan';

export interface AccountUser {
  id: string;
  email: string | null;
  name: string | null;
  plan: PlanId;
  until: string | null;
  lifetime: boolean;
  trialUsed: boolean;
}

interface AccountState {
  user: AccountUser | null;
  setUser: (u: AccountUser | null) => void;
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => {
        set({ user });
        if (user) usePlanStore.getState().setPaid(user.plan, user.lifetime ? null : user.until ? Date.parse(user.until) : null);
      },
    }),
    { name: 'montazh-account' },
  ),
);

/** Тариф с сервера после входа и оплаты. Без сети — остаётся последний известный. */
export async function refreshAccount(): Promise<void> {
  if (!useAccount.getState().user) return;
  try {
    const { user } = await api<{ user: AccountUser }>('/api/me');
    useAccount.getState().setUser(user);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) useAccount.setState({ user: null });
  }
}

export async function signIn(mode: 'login' | 'register', email: string, password: string): Promise<AccountUser> {
  const source = usePlanStore.getState().firstSource?.route;
  const { user } = await api<{ user: AccountUser }>(`/api/auth/${mode}`, { body: { email, password, source } });
  useAccount.getState().setUser(user);
  // Пробный период, начатый на устройстве, переносим в аккаунт (один раз на аккаунт)
  const p = usePlanStore.getState();
  if (!user.trialUsed && user.plan === 'free' && p.trialUntil && p.trialUntil > Date.now()) {
    try {
      const r = await api<{ user: AccountUser }>('/api/billing/trial', { method: 'POST', body: {} });
      useAccount.getState().setUser(r.user);
      return r.user;
    } catch { /* триал на устройстве продолжает работать */ }
  }
  return user;
}

export async function signOut(): Promise<void> {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* выйдем локально */ }
  useAccount.setState({ user: null });
  usePlanStore.getState().setPaid('free', null);
}
