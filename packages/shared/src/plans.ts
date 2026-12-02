/**
 * Тарифы «Монтажа» — единственное место с ценами (утверждено владельцем 27.11.2026,
 * prompt.decisions_final). Бесплатное никогда не становится платным.
 */
export type PlanId = 'free' | 'pro' | 'brigada';
export type BillingPeriod = 'month' | 'year' | 'lifetime';

export interface PlanPrice { period: BillingPeriod; rub: number; label: string; hint?: string }

export const PRO_PRICES: PlanPrice[] = [
  { period: 'year', rub: 2490, label: '2 490 ₽ в год', hint: 'это 207 ₽ в месяц' },
  { period: 'month', rub: 349, label: '349 ₽ в месяц' },
  { period: 'lifetime', rub: 4990, label: '4 990 ₽ навсегда', hint: 'один платёж' },
];

export const BRIGADA_PRICES: PlanPrice[] = [
  { period: 'year', rub: 9900, label: '9 900 ₽ в год', hint: 'до 5 человек' },
  { period: 'year', rub: 14900, label: '14 900 ₽ в год', hint: 'до 15 человек' },
];

export const TRIAL_DAYS: Record<Exclude<PlanId, 'free'>, number> = { pro: 7, brigada: 14 };

/** Лимиты бесплатного тарифа (уже созданные данные никогда не блокируются). */
export const FREE_LIMITS = { projects: 3, passports: 1, estimates: 0 } as const;

export const PLAN_FEATURES: Record<PlanId, string[]> = {
  free: [
    'Все калькуляторы и «Прибор → решение»',
    'Справочник ПУЭ, СП, ГОСТ',
    'Конструктор щита и спецификация',
    '3 проекта и 1 паспорт щита',
    'Работает без интернета',
  ],
  pro: [
    'Смета из расчёта со своими расценками',
    'PDF и CSV с вашей шапкой, без нашего логотипа',
    'Паспорта щитов с QR без лимита',
    'Проекты без лимита',
    'Синхронизация между устройствами',
  ],
  brigada: [
    'Всё из PRO для каждого в бригаде',
    'Объекты: задачи, замеры с фото и GPS',
    'Материалы, заявки, оплаты по этапам',
    'Акты КС-2, КС-3 и М-29',
    'Общие расценки и логотип фирмы',
  ],
};
