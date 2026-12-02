/**
 * Данные конструктора щита: шаблоны групп, модульность аппаратов,
 * размерные ряды боксов и ориентировочные цены закупки (рынок РФ).
 *
 * Нормативная база шаблонов — ПУЭ 7 изд. (7.1.48, 7.1.79, 7.1.82–7.1.84),
 * СП 256.1325800.2016 (п. 12.3), ГОСТ IEC 60898-1-2020, ГОСТ IEC 61009-2020
 * (АВДТ — дифференциальные автоматы).
 * Цены — ОРИЕНТИР для сметы закупки (диапазоны рынка РФ, пересмотр 06.11.2026):
 * перед покупкой сверяйтесь с актуальным прайсом поставщика.
 */

/** Обработка группы: нужна ли УЗО и почему (норма). */
export type RcdRequirement = 'required' | 'recommended' | 'none';

/** Шаблон типовой группы для конструктора щита. */
export interface BoardGroupPreset {
  id: string;
  /** Название группы в спецификации */
  title: string;
  /** Мощность по умолчанию, кВт */
  powerKw: number;
  /** Сеть группы: 1 или 3 фазы */
  phases: 1 | 3;
  /** cos φ по умолчанию */
  cosPhi: number;
  /** Требование УЗО для этого типа нагрузки */
  rcd: RcdRequirement;
  /** Рекомендуемая кривая расцепителя */
  curve: 'B' | 'C' | 'D';
  /** Особо опасное помещение (ванная, улица) — уставка 10 мА и надпись */
  wet?: boolean;
  /** Двигатели/сварка — пусковые токи (кривая D, предупреждение) */
  motor?: boolean;
  /** Минимальное сечение меди линии (СП 256 п. 12.3: розетки ≥ 2,5 мм², свет ≥ 1,5 мм²) */
  minSectionMm2?: number;
  /** Обоснование для подсказки в UI */
  note?: string;
}

/** Шаблоны групп (практика, согласована с ПУЭ 7.1 и СП 256). */
export const BOARD_GROUP_PRESETS: BoardGroupPreset[] = [
  {
    id: 'sockets', title: 'Розетки комнаты', powerKw: 2.5, phases: 1, cosPhi: 0.98,
    rcd: 'required', curve: 'C', minSectionMm2: 2.5,
    note: 'Розеточные группы — УЗО до 30 мА (ПУЭ 7.1.79). Сечение розеточных линий — 2,5 мм² (СП 256, п. 12.3).',
  },
  {
    id: 'light', title: 'Освещение', powerKw: 0.6, phases: 1, cosPhi: 0.95,
    rcd: 'recommended', curve: 'B', minSectionMm2: 1.5,
    note: 'Кривая B — запас по пусковым токам ламп. Сечение линий освещения — от 1,5 мм² (СП 256, п. 12.3).',
  },
  {
    id: 'bathroom', title: 'Розетки ванной/санузла', powerKw: 2.0, phases: 1, cosPhi: 0.98,
    rcd: 'required', curve: 'C', wet: true, minSectionMm2: 2.5,
    note: 'Розетки ванных — через УЗО до 30 мА; рекомендуется 10 мА (ПУЭ 7.1.48, 7.1.82).',
  },
  {
    id: 'hob', title: 'Варочная панель + духовка', powerKw: 7.4, phases: 1, cosPhi: 0.98,
    rcd: 'required', curve: 'C', minSectionMm2: 6,
    note: 'Мощная нагрузка: линия отдельная, автомат и кабель — по расчёту, УЗО 30 мА.',
  },
  {
    id: 'dishwasher', title: 'Посудомоечная машина', powerKw: 2.2, phases: 1, cosPhi: 0.98,
    rcd: 'required', curve: 'C', minSectionMm2: 2.5,
    note: 'Влажное помещение с электроникой — УЗО 30 мА тип A (ПУЭ 7.1.78, 7.1.82).',
  },
  {
    id: 'washing', title: 'Стиральная машина', powerKw: 2.5, phases: 1, cosPhi: 0.98,
    rcd: 'required', curve: 'C', minSectionMm2: 2.5,
    note: 'Влажное помещение с электроникой — УЗО 30 мА тип A (ПУЭ 7.1.78, 7.1.82).',
  },
  {
    id: 'water-heater', title: 'Водонагреватель (бойлер)', powerKw: 2.0, phases: 1, cosPhi: 0.98,
    rcd: 'required', curve: 'C', wet: true, minSectionMm2: 2.5,
    note: 'ТЭН в воде — особо опасное помещение, УЗО 30 мА, рекомендуется 10 мА (ПУЭ 7.1.82).',
  },
  {
    id: 'aircon', title: 'Кондиционер', powerKw: 1.5, phases: 1, cosPhi: 0.85,
    rcd: 'recommended', curve: 'C', motor: true, minSectionMm2: 2.5,
    note: 'Компрессор — пусковые токи; кривая C с запасом или D при частых пусках.',
  },
  {
    id: 'outdoor', title: 'Улица / розетки снаружи', powerKw: 1.5, phases: 1, cosPhi: 0.98,
    rcd: 'required', curve: 'C', wet: true, minSectionMm2: 2.5,
    note: 'Розетки вне помещений — УЗО до 30 мА обязательно (ПУЭ 7.1.82).',
  },
  {
    id: 'workshop', title: 'Станки / компрессор (гараж)', powerKw: 3.0, phases: 1, cosPhi: 0.85,
    rcd: 'required', curve: 'D', motor: true, minSectionMm2: 2.5,
    note: 'Двигатели — кривая D (10…20·In), чтобы пусковой ток не выбивал автомат.',
  },
  {
    id: 'oven3', title: 'Печь 3ф / плита 3ф', powerKw: 10.5, phases: 3, cosPhi: 0.98,
    rcd: 'required', curve: 'C', minSectionMm2: 4,
    note: 'Трёхфазная нагрузка: автомат 3P, УЗО 4P 30 мА (ПУЭ 7.1.79).',
  },
  {
    id: 'other', title: 'Другая нагрузка', powerKw: 1.0, phases: 1, cosPhi: 0.95,
    rcd: 'recommended', curve: 'C', minSectionMm2: 2.5,
    note: 'Задайте мощность и длину вручную — расчёт подскажет защиту.',
  },
];

/** Модули DIN 35 мм на аппарат: автомат по числу полюсов. */
export function breakerModules(poles: 1 | 2 | 3 | 4): number {
  return poles;
}

/** Ряд размеров боксов (модулей DIN) с ценовыми диапазонами. */
export interface BoxSizeRow {
  modules: number;
  /** Диапазон цен «эконом» (IEK/EKF/Chint), ₽ */
  budget: [number, number];
  /** Диапазон цен «премиум» (ABB/Legrand/Schneider), ₽ */
  premium: [number, number];
}

/** Боксы считаются с рейками и нулевыми шинами (N+PE) в комплекте. */
export const BOX_SIZES: BoxSizeRow[] = [
  { modules: 12, budget: [900, 2200], premium: [2100, 4800] },
  { modules: 18, budget: [1100, 2800], premium: [2600, 6000] },
  { modules: 24, budget: [1400, 3400], premium: [3200, 7200] },
  { modules: 36, budget: [2000, 4800], premium: [4600, 10400] },
  { modules: 48, budget: [2600, 6200], premium: [6000, 13400] },
  { modules: 72, budget: [3600, 8600], premium: [8400, 18600] },
];

/** Цена кабеля ВВГнг(А)-LS 3-жильный за метр по сечению, ₽/м. */
export const CABLE_PRICE_PER_M: Record<string, [number, number]> = {
  '1.5': [42, 70],
  '2.5': [62, 105],
  '4': [95, 155],
  '6': [140, 230],
  '10': [220, 360],
  '16': [330, 540],
};

/** Диапазоны цен аппаратов, ₽: [эконом (IEK/EKF/Chint/ТДМ), премиум (ABB/Legrand/Schneider)]. */
export const DEVICE_PRICES = {
  /** Автомат 1P */
  breaker1p: [120, 280] as [number, number],
  /** Автомат 1P премиум */
  breaker1pPremium: [380, 950] as [number, number],
  /** Автомат 3P */
  breaker3p: [480, 1100] as [number, number],
  /** Автомат 3P премиум */
  breaker3pPremium: [1400, 3200] as [number, number],
  /** Вводной автомат 2P (до 63 А) */
  breakerIn2p: [350, 800] as [number, number],
  /** Вводной автомат 2P премиум */
  breakerIn2pPremium: [900, 2200] as [number, number],
  /** Вводной автомат 3P */
  breakerIn3p: [700, 1600] as [number, number],
  /** Вводной автомат 3P премиум */
  breakerIn3pPremium: [1800, 4200] as [number, number],
  /** УЗО 2P (10/30 мА) */
  rcd2p: [850, 1900] as [number, number],
  /** УЗО 2P премиум */
  rcd2pPremium: [2300, 5200] as [number, number],
  /** УЗО 4P (10/30 мА) */
  rcd4p: [1600, 3600] as [number, number],
  /** УЗО 4P премиум */
  rcd4pPremium: [4200, 9200] as [number, number],
  /** Противопожарное/селективное УЗО S 300 мА 2P */
  rcdFire2p: [1800, 3800] as [number, number],
  /** Противопожарное УЗО S 300 мА 2P премиум */
  rcdFire2pPremium: [4200, 8800] as [number, number],
  /** Противопожарное/селективное УЗО S 300 мА 4P */
  rcdFire4p: [2800, 5800] as [number, number],
  /** Противопожарное УЗО S 300 мА 4P премиум */
  rcdFire4pPremium: [6400, 12800] as [number, number],
  /** Дифавтомат (АВДТ) 1P+N, 10/30 мА — 2 модуля, экономит 1 модуль против пары */
  rcbo1pN: [950, 2100] as [number, number],
  /** Дифавтомат (АВДТ) 1P+N премиум */
  rcbo1pNPremium: [2400, 5600] as [number, number],
  /** Дифавтомат (АВДТ) 3P+N (4 модуля) 30 мА */
  rcbo3pN: [3200, 6800] as [number, number],
  /** Дифавтомат (АВДТ) 3P+N премиум */
  rcbo3pNPremium: [7600, 15400] as [number, number],
} as const;

/** Расходники по группе: гофра, крепёж, клеммы, зачистка — ₽ за линию (диапазон). */
export const GROUP_CONSUMABLES: [number, number] = [350, 900];

/** Шины N/PE, клеммы, стяжки, маркировка — ₽ на щит целиком (диапазон). */
export const BOARD_EXTRAS: [number, number] = [500, 1600];

/** Запас кабеля на разделку/подвод к щиту, % */
export const CABLE_SPARE_PERCENT = 15;

/** Уровень цен бренда для сметы. */
export type PriceTier = 'budget' | 'premium';

export const PRICE_TIER_LABEL: Record<PriceTier, string> = {
  budget: 'Эконом (IEK, EKF, Chint, ТДМ)',
  premium: 'Премиум (ABB, Legrand, Schneider Electric)',
};
