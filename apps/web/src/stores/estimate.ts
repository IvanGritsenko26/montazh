import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useLiveQuery } from 'dexie-react-hooks';
import { REGIONS } from '@/features/estimate/priceBook';
import { db } from '@/db/schema';

interface EstimateSettings {
  regionId: string;
  setRegion: (id: string) => void;
}

export const useEstimateSettings = create<EstimateSettings>()(
  persist((set) => ({ regionId: 'center', setRegion: (regionId) => set({ regionId }) }), { name: 'montazh-estimate' }),
);

export function useRegionK(): number {
  const id = useEstimateSettings((s) => s.regionId);
  return REGIONS.find((r) => r.id === id)?.k ?? 1;
}

/** Правки расценок пользователя как словарь id → цена. */
export function useOverrides(): Record<string, number> {
  const list = useLiveQuery(() => db.priceBook.toArray(), []);
  return Object.fromEntries((list ?? []).map((o) => [o.id, o.price]));
}
