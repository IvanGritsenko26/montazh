/**
 * Расчётное ядро: подбор автоматического выключателя и УЗО.
 *
 * Нормативная база (все числа — из src/data/norms, источник info.md):
 * - ГОСТ IEC 60898-1-2020 — ряд In 6–63 А, кривые B (3…5·In), C (5…10·In), D (10…20·In);
 * - ГОСТ Р 50571.4.43-2012, п. 433.1 — координация I_B ≤ I_n ≤ I_Z, I_2 ≤ 1,45·I_Z;
 * - ПУЭ 3.1.4 — автомат выбирается по длительно допустимому току проводника;
 * - ПУЭ 7.1.48, 7.1.78, 7.1.79, 7.1.82, 7.1.83, 7.1.84 — уставки и типы УЗО.
 */

import {
  BREAKER_CURVES,
  BREAKER_RATINGS_A,
  COORDINATION_RULE,
  PUE_7_1_83_LEAKAGE,
  PUE_7_1_79_MAX_SOCKET_RCD_MA,
  PUE_7_1_84_FIRE_RCD_MA,
  RCD_TYPES,
  type RcdType,
} from '@montazh/norms-data';
import { fmt, fmtSection, type EngineStatus, type EngineStep } from './common';

export type { RcdType } from '@montazh/norms-data';

export type BreakerCurveLetter = 'B' | 'C' | 'D';

export interface BreakerInput {
  /** Расчётный ток нагрузки I_B, А */
  ib: number;
  /** Длительно допустимый ток кабеля линии I_Z, А (если известен — проверяется координация) */
  iz?: number | null;
  /** Сечение жилы, мм² (для текста решения) */
  sectionMm2?: number | null;
  /** Характеристика мгновенного расцепления */
  curve: BreakerCurveLetter;
  /** Есть ли двигатели/сварка (высокие пусковые токи) */
  hasMotorLoads?: boolean;
}

export interface BreakerResult {
  status: EngineStatus;
  /** Подобранный номинал In, А (null — вне ряда 6–63 А) */
  ratingA: number | null;
  /** Кривая расцепления */
  curve: BreakerCurveLetter;
  /** Нижняя граница мгновенного расцепления, А */
  tripMinA: number | null;
  /** Верхняя граница мгновенного расцепления, А */
  tripMaxA: number | null;
  /** Координация I_B ≤ I_n ≤ I_Z (null — I_Z не задан) */
  coordinationOk: boolean | null;
  /** Проверка I_2 ≤ 1,45·I_Z (null — I_Z не задан) */
  i2Ok: boolean | null;
  /** Текстовые предупреждения и рекомендации */
  warnings: string[];
  /** Пошаговое решение */
  steps: EngineStep[];
}

/** Подбор автомата: ближайший номинал ряда ≥ I_B, проверка I_n ≤ I_Z. */
export function calcBreaker(input: BreakerInput): BreakerResult {
  const warnings: string[] = [];
  const steps: EngineStep[] = [];
  const iz = input.iz ?? null;

  if (input.ib <= 0) {
    return {
      status: 'danger',
      ratingA: null,
      curve: input.curve,
      tripMinA: null,
      tripMaxA: null,
      coordinationOk: null,
      i2Ok: null,
      warnings: ['Введите ток нагрузки больше нуля.'],
      steps,
    };
  }

  if (iz !== null && iz < input.ib) {
    warnings.push(
      `Кабель перегружен ещё до автомата: I_Z = ${fmt(iz)} А < I_B = ${fmt(input.ib)} А. Сначала увеличьте сечение линии.`,
    );
  }

  const rating = BREAKER_RATINGS_A.find((r) => r >= input.ib) ?? null;

  const curveMeta = BREAKER_CURVES.find((c) => c.curve === input.curve) ?? BREAKER_CURVES[1];
  const tripMin = rating !== null ? curveMeta.minMultiple * rating : null;
  const tripMax = rating !== null ? curveMeta.maxMultiple * rating : null;

  // --- Шаг 1: правило координации ---
  steps.push({
    title: 'Правило координации автомата и кабеля',
    formula: COORDINATION_RULE.formula,
    substitution:
      iz !== null && rating !== null
        ? `${fmt(input.ib)} ≤ ${fmt(rating, 0)} ≤ ${fmt(iz)} А`
        : `I_B = ${fmt(input.ib)} А → ближайший номинал ≥ I_B`,
    norm: { label: 'ГОСТ Р 50571.4.43-2012, п. 433.1', anchor: 'gost-50571-433-1' },
  });

  // --- Шаг 2: выбор ступени из ряда ---
  if (rating !== null) {
    const idx = BREAKER_RATINGS_A.indexOf(rating);
    const lo = BREAKER_RATINGS_A[Math.max(0, idx - 2)];
    const hi = BREAKER_RATINGS_A[Math.min(BREAKER_RATINGS_A.length - 1, idx + 2)];
    steps.push({
      title: 'Выбор ступени из ряда номиналов',
      formula: 'I_n ≥ I_B (ГОСТ IEC 60898-1-2020)',
      substitution: `Ряд: …${fmt(lo, 0)}, ${fmt(rating, 0)} ← выбран, ${fmt(hi, 0)}… (${fmt(input.ib)} ≤ ${fmt(rating, 0)} А)`,
      norm: { label: 'ГОСТ IEC 60898-1-2020', anchor: 'gost-60898' },
    });
  }

  // --- Шаг 3: проверка по кабелю ---
  let coordinationOk: boolean | null = null;
  let i2Ok: boolean | null = null;
  if (iz !== null && rating !== null) {
    coordinationOk = input.ib <= rating && rating <= iz;
    // I_2 ≤ 1,45·I_Z при I_n ≤ I_Z для модульных автоматов выполняется автоматически
    i2Ok = rating <= iz;
    steps.push({
      title: 'Проверка по кабелю линии',
      formula: 'I_n ≤ I_Z и I_2 ≤ 1,45·I_Z',
      substitution: `${fmt(rating, 0)} ≤ ${fmt(iz)} А ${
        input.sectionMm2 ? `(I_Z ${fmtSection(input.sectionMm2)}) ` : ''
      }${coordinationOk ? '✓' : '✗ — автомат не защищает кабель, увеличьте сечение'}`,
      norm: { label: 'ПУЭ 3.1.4', anchor: 'pue-3-1-4' },
    });
    if (!coordinationOk) {
      warnings.push(
        `Автомат ${fmt(rating, 0)} А не защищает кабель (I_Z = ${fmt(iz)} А). Увеличьте сечение или снизьте номинал (если позволяет нагрузка).`,
      );
    }
  }

  // --- Шаг 4: кривая расцепления ---
  if (rating !== null && tripMin !== null && tripMax !== null) {
    steps.push({
      title: `Характеристика расцепления ${input.curve}`,
      formula: `${curveMeta.label} (мгновенный расцепитель)`,
      substitution: `${curveMeta.minMultiple}…${curveMeta.maxMultiple} · ${fmt(rating, 0)} = ${fmt(tripMin, 0)}…${fmt(tripMax, 0)} А — пусковой ток ниже ${fmt(tripMin, 0)} А не расцепит автомат мгновенно`,
      norm: { label: 'ГОСТ IEC 60898-1-2020', anchor: 'gost-60898' },
    });
  }

  if (input.hasMotorLoads && input.curve !== 'D') {
    warnings.push(
      'Есть двигатели/сварка: рассмотрите кривую D (10…20·In) или поднимите номинал на ступень, чтобы пусковой ток не выбивал автомат.',
    );
  }
  if (rating === null) {
    warnings.push('Ток нагрузки выше 63 А — модульный ряд ГОСТ IEC 60898-1-2020 не подходит, нужен автомат в литом корпусе.');
  }

  let status: EngineStatus = 'ok';
  if (rating === null || coordinationOk === false || (iz !== null && iz < input.ib)) {
    status = 'danger';
  } else if (warnings.length > 0) {
    status = 'warning';
  }

  return {
    status,
    ratingA: rating,
    curve: input.curve,
    tripMinA: tripMin,
    tripMaxA: tripMax,
    coordinationOk,
    i2Ok,
    warnings,
    steps,
  };
}

/* ============================== УЗО ============================== */

/** Место установки линии (определяет требуемую уставку). */
export type RcdLocation = 'sockets' | 'bathroom' | 'outdoor' | 'main' | 'kids';

export interface RcdLocationMeta {
  id: RcdLocation;
  label: string;
  /** Требуемая максимальная уставка, мА */
  requiredMaxMa: number;
  /** Рекомендуемая уставка, мА */
  recommendedMa: number;
  /** Обоснование по норме */
  normText: string;
  norm: { label: string; anchor: string };
}

/** Требования к уставкам УЗО по месту установки (ПУЭ 7.1.48, 7.1.79, 7.1.82, 7.1.84). */
export const RCD_LOCATIONS: RcdLocationMeta[] = [
  {
    id: 'sockets',
    label: 'Розетки комнат',
    requiredMaxMa: PUE_7_1_79_MAX_SOCKET_RCD_MA,
    recommendedMa: 30,
    normText: 'Розеточные группы — УЗО с уставкой до 30 мА.',
    norm: { label: 'ПУЭ 7.1.79', anchor: 'pue-7-1-79' },
  },
  {
    id: 'bathroom',
    label: 'Ванная / санузел (зона 3)',
    requiredMaxMa: PUE_7_1_79_MAX_SOCKET_RCD_MA,
    recommendedMa: 10,
    normText:
      'Розетки в ванных — только зона 3, через разделительный трансформатор или УЗО до 30 мА; рекомендуется 10 мА.',
    norm: { label: 'ПУЭ 7.1.48, 7.1.82', anchor: 'pue-7-1-48' },
  },
  {
    id: 'outdoor',
    label: 'Улица / розетки вне помещений',
    requiredMaxMa: PUE_7_1_79_MAX_SOCKET_RCD_MA,
    recommendedMa: 30,
    normText: 'УЗО до 30 мА обязательно для розеток вне помещений и в особо опасных помещениях.',
    norm: { label: 'ПУЭ 7.1.82', anchor: 'pue-7-1-82' },
  },
  {
    id: 'main',
    label: 'Ввод (противопожарное)',
    requiredMaxMa: PUE_7_1_84_FIRE_RCD_MA,
    recommendedMa: PUE_7_1_84_FIRE_RCD_MA,
    normText: 'Противопожарное УЗО на вводе — до 300 мА; для небольших объектов допустимо 100 мА.',
    norm: { label: 'ПУЭ 7.1.84', anchor: 'pue-7-1-84' },
  },
  {
    id: 'kids',
    label: 'Детская',
    requiredMaxMa: PUE_7_1_79_MAX_SOCKET_RCD_MA,
    recommendedMa: 10,
    normText:
      'Розеточные группы — УЗО до 30 мА (7.1.79); в детской рекомендуется более чувствительное УЗО 10 мА.',
    norm: { label: 'ПУЭ 7.1.79', anchor: 'pue-7-1-79' },
  },
];

export interface RcdInput {
  /** Где стоит линия */
  location: RcdLocation;
  /** Ток нагрузки группы I_B, А (для расчёта утечки) */
  loadA: number;
  /** Длина фазного проводника, м */
  lengthM: number;
  /** Тип УЗО по форме тока утечки */
  rcdType: RcdType;
}

export interface RcdResult {
  status: EngineStatus;
  /** Рекомендуемая уставка I_Δn, мА */
  ratingMa: number;
  /** Максимально допустимая по норме уставка для этого места, мА */
  requiredMaxMa: number;
  /** Расчётная суммарная утечка, мА (ПУЭ 7.1.83) */
  leakageMa: number;
  /** Допустимая утечка = 1/3 · I_Δn, мА */
  leakageLimitMa: number;
  /** Утечка в допуске */
  leakageOk: boolean;
  /** Тип УЗО и его пояснение */
  rcdType: RcdType;
  rcdTypeNote: string;
  /** Локация и её нормативное обоснование */
  locationMeta: RcdLocationMeta;
  /** Текстовые предупреждения */
  warnings: string[];
  /** Пошаговое решение */
  steps: EngineStep[];
}

/**
 * Расчёт суммарной утечки по ПУЭ 7.1.83:
 * I_ут = 0,4 мА · I_B + 10 мкА · L (L — длина фазного проводника, м).
 */
export function calcLeakageMa(loadA: number, lengthM: number): number {
  return PUE_7_1_83_LEAKAGE.perAmpereMa * loadA + (PUE_7_1_83_LEAKAGE.perMeterUa / 1000) * lengthM;
}

/** Подбор УЗО: уставка по месту установки + проверка утечки по 7.1.83. */
export function calcRcd(input: RcdInput): RcdResult {
  const meta = RCD_LOCATIONS.find((l) => l.id === input.location) ?? RCD_LOCATIONS[0];
  const warnings: string[] = [];
  const steps: EngineStep[] = [];

  const ratingMa = meta.recommendedMa;
  const leakageMa = calcLeakageMa(input.loadA, input.lengthM);
  const leakageLimitMa = PUE_7_1_83_LEAKAGE.maxFraction * ratingMa;
  const leakageOk = leakageMa <= leakageLimitMa;

  // --- Шаг 1: требуемая уставка по месту установки ---
  steps.push({
    title: 'Требуемая уставка по месту установки',
    substitution: `${meta.label}: ${meta.normText} → I_Δn = ${fmt(ratingMa, 0)} мА`,
    norm: meta.norm,
  });

  // --- Шаг 2: расчёт утечки ---
  steps.push({
    title: 'Расчёт суммарной утечки',
    formula: 'I_ут = 0,4 мА · I_B + 10 мкА · L',
    substitution: `I_ут = 0,4 · ${fmt(input.loadA)} + 0,01 · ${fmt(input.lengthM, 0)} = ${fmt(leakageMa)} мА`,
    norm: { label: 'ПУЭ 7.1.83', anchor: 'pue-7-1-83' },
  });

  // --- Шаг 3: проверка допуска ---
  steps.push({
    title: 'Проверка на ложные срабатывания',
    formula: 'I_ут ≤ 1/3 · I_Δn',
    substitution: `${fmt(leakageMa)} ≤ ${fmt(leakageLimitMa)} мА (1/3 · ${fmt(ratingMa, 0)}) ${
      leakageOk ? '✓ — ложных срабатываний не будет' : '✗ — утечка выше допуска'
    }`,
    norm: { label: 'ПУЭ 7.1.83', anchor: 'pue-7-1-83' },
  });

  // --- Шаг 4: тип УЗО ---
  steps.push({
    title: `Тип УЗО: ${input.rcdType}`,
    substitution: RCD_TYPES[input.rcdType],
    norm: { label: 'ПУЭ 7.1.78', anchor: 'pue-7-1-78' },
  });

  if (!leakageOk) {
    warnings.push(
      `Утечка ${fmt(leakageMa)} мА превышает 1/3 уставки (${fmt(leakageLimitMa)} мА) — возможны ложные срабатывания. Разбейте группу на две линии или сократите длину.`,
    );
  }
  if (input.location === 'main') {
    warnings.push(
      'Селективность с групповыми УЗО: у вводного уставка и время срабатывания ≥ 3× от нижестоящих (ПУЭ 7.1.73) — проверьте в калькуляторе селективности.',
    );
  }
  if (input.rcdType === 'AC' && (input.location === 'sockets' || input.location === 'kids' || input.location === 'bathroom')) {
    warnings.push(
      'Для розеток с электроникой (стиральная машина, ПК, диммеры) рекомендуется тип A — он реагирует и на пульсирующий ток утечки (ПУЭ 7.1.78).',
    );
  }

  const status: EngineStatus = !leakageOk ? 'warning' : warnings.length > 0 && input.rcdType === 'AC' ? 'warning' : 'ok';

  return {
    status,
    ratingMa,
    requiredMaxMa: meta.requiredMaxMa,
    leakageMa,
    leakageLimitMa,
    leakageOk,
    rcdType: input.rcdType,
    rcdTypeNote: RCD_TYPES[input.rcdType],
    locationMeta: meta,
    warnings,
    steps,
  };
}
