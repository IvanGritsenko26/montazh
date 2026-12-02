/**
 * Тарифы продукта СП52.
 * Все данные скопированы из /mnt/agents/output/info.md (§14).
 * Проверено 31.10.2026.
 */

/** Тарифный план. */
export interface Tariff {
  /** Идентификатор */
  id: 'free' | 'pro' | 'brigada';
  /** Название */
  name: string;
  /** Цена в месяц, ₽ (0 — бесплатно) */
  pricePerMonthRub: number;
  /** Цена в год, ₽ (если есть годовая оплата) */
  pricePerYearRub?: number;
  /** Скидка при годовой оплате, % (если есть) */
  yearDiscountPercent?: number;
  /** Число мест (для командных тарифов) */
  seats?: number;
  /** Пробный период, дней (если есть) */
  trialDays?: number;
  /** Краткое описание */
  description: string;
}

/**
 * Тарифы (info.md §14). Проверено 31.10.2026.
 */
export const TARIFFS: Tariff[] = [
  {
    id: 'free',
    name: 'Free',
    pricePerMonthRub: 0,
    description: 'Справочник + базовые калькуляторы, без регистрации',
  },
  {
    id: 'pro',
    name: 'Pro',
    pricePerMonthRub: 500,
    pricePerYearRub: 4990,
    yearDiscountPercent: 17,
    trialDays: 14,
    description: 'Все расчёты, объекты, учёт, документы',
  },
  {
    id: 'brigada',
    name: 'Бригада',
    pricePerMonthRub: 1500,
    seats: 5,
    description: 'Роли, общие объекты, сводные ведомости',
  },
];

/**
 * Способы оплаты и дорожная карта (info.md §14): ЮKassa/CloudPayments
 * (карты РФ, СБП); дорожная карта: КС-2/КС-3, акты скрытых работ, ЭФИ-протоколы.
 * Проверено 31.10.2026.
 */
export const PAYMENT_INFO = {
  providers: ['ЮKassa', 'CloudPayments'],
  methods: 'Карты РФ, СБП',
  roadmap: ['КС-2/КС-3', 'Акты скрытых работ', 'ЭФИ-протоколы'],
} as const;
