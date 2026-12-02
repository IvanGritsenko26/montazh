import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Шапка исполнителя для всех документов (паспорт, смета, акты). Без брендинга приложения. */
export interface Contractor {
  name: string;
  phone: string;
  status: '' | 'Самозанятый' | 'ИП' | 'ООО';
  inn: string;
  city: string;
  /** Логотип как data:URL (сжатый) */
  logo: string;
}

interface ContractorState extends Contractor {
  set: (patch: Partial<Contractor>) => void;
}

export const useContractor = create<ContractorState>()(
  persist(
    (set) => ({
      name: '', phone: '', status: '', inn: '', city: '', logo: '',
      set: (patch) => set(patch),
    }),
    { name: 'montazh-contractor' },
  ),
);

export function contractorLine(c: Contractor): string {
  return [c.name, c.status, c.inn ? `ИНН ${c.inn}` : '', c.phone].filter(Boolean).join(' · ');
}
