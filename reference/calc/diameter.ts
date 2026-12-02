/**
 * Проверка фактического сечения жилы по диаметру (штангенциркуль).
 *
 * Моножила (класс 1): S = π·d²/4.
 * Многопроволочная жила: S = n·π·d²/4, где d — диаметр одной проволоки, n — их число.
 *
 * Пороги занижения (info.md §11): ≤ 10 % — норма; 10–20 % — предупреждение
 * (допустимый ток снижать пропорционально); > 20 % — опасно, кабель не
 * соответствует ГОСТ 22483-2012 (контроль также по удельному сопротивлению).
 */
import {
  GOST_22483_ALUMINIUM_RESISTANCE,
  GOST_22483_COPPER_RESISTANCE,
  NOMINAL_CORE_DIAMETERS_MM,
  SECTION_UNDERSTATEMENT_THRESHOLDS,
} from '@/data/norms';
import type { ConductorMaterial } from '@/lib/calc/phaseZero';

export interface DiameterInput {
  /** Заявленное сечение по маркировке, мм² */
  declaredSectionMm2: number;
  /** Замеренный диаметр одной проволоки, мм */
  wireDiameterMm: number;
  /** Число проволок в жиле (1 — монолитная жила класса 1) */
  wiresCount: number;
  /** Материал жилы для контроля по сопротивлению (по умолчанию медь) */
  material?: ConductorMaterial;
}

/** Контроль по удельному сопротивлению (ГОСТ 22483-2012). */
export interface ResistanceControl {
  /** Норма для заявленного сечения, Ом/км */
  normOhmPerKm: number;
  /** Ожидаемое сопротивление при фактическом сечении, Ом/км */
  expectedOhmPerKm: number;
  /** true — ожидаемое сопротивление выше нормы (сечение занижено) */
  exceeds: boolean;
}

export interface DiameterResult {
  /** Фактическое сечение, мм² */
  actualSectionMm2: number;
  /** Доля занижения (0,176 = 17,6 %; отрицательная — сечение завышено) */
  understatementFraction: number;
  /** Занижение в процентах */
  understatementPercent: number;
  status: 'ok' | 'warning' | 'danger';
  /** Эталонный диаметр моножилы для заявленного сечения (класс 1), мм */
  nominalDiameterMm?: number;
  /** Эквивалентный контроль по сопротивлению */
  resistance?: ResistanceControl;
}

/** Площадь круга по диаметру: S = π·d²/4. */
export function areaOfDiameter(diameterMm: number): number {
  return (Math.PI * diameterMm * diameterMm) / 4;
}

/** Эталонный диаметр монолитной медной жилы (класс 1) для сечения, мм. */
export function nominalDiameter(sectionMm2: number): number | undefined {
  return NOMINAL_CORE_DIAMETERS_MM.find((p) => p.section === sectionMm2)?.diameterMm;
}

/** Пороги оценки занижения сечения. */
export const UNDERSTATEMENT = SECTION_UNDERSTATEMENT_THRESHOLDS;

/**
 * Оценка статуса по доле занижения:
 * ≤ 10 % — ok; 10–20 % — warning; > 20 % — danger.
 */
export function statusOfUnderstatement(fraction: number): 'ok' | 'warning' | 'danger' {
  if (fraction > SECTION_UNDERSTATEMENT_THRESHOLDS.dangerFraction) return 'danger';
  if (fraction > SECTION_UNDERSTATEMENT_THRESHOLDS.warningFraction) return 'warning';
  return 'ok';
}

/** Расчёт фактического сечения и оценка занижения. */
export function calcDiameter(input: DiameterInput): DiameterResult {
  const { declaredSectionMm2, wireDiameterMm, wiresCount, material = 'Cu' } = input;
  if (!(declaredSectionMm2 > 0)) throw new Error('Заявленное сечение должно быть больше нуля');
  if (!(wireDiameterMm > 0)) throw new Error('Диаметр должен быть больше нуля');
  if (!Number.isInteger(wiresCount) || wiresCount < 1) {
    throw new Error('Число проволок — целое, не меньше 1');
  }

  const actualSectionMm2 = wiresCount * areaOfDiameter(wireDiameterMm);
  const understatementFraction = (declaredSectionMm2 - actualSectionMm2) / declaredSectionMm2;
  const status = statusOfUnderstatement(understatementFraction);

  const result: DiameterResult = {
    actualSectionMm2,
    understatementFraction,
    understatementPercent: understatementFraction * 100,
    status,
    nominalDiameterMm: wiresCount === 1 ? nominalDiameter(declaredSectionMm2) : undefined,
  };

  // Эквивалентный контроль по сопротивлению: R0 обратно пропорционально сечению.
  const table = material === 'Cu' ? GOST_22483_COPPER_RESISTANCE : GOST_22483_ALUMINIUM_RESISTANCE;
  const normPoint = table.find((p) => p.section === declaredSectionMm2);
  if (normPoint && actualSectionMm2 > 0) {
    const expectedOhmPerKm = (normPoint.ohmPerKm * declaredSectionMm2) / actualSectionMm2;
    result.resistance = {
      normOhmPerKm: normPoint.ohmPerKm,
      expectedOhmPerKm,
      exceeds: expectedOhmPerKm > normPoint.ohmPerKm,
    };
  }

  return result;
}
