/**
 * Сопротивления жил (ГОСТ 22483-2012 / МЭК 60228) и контроль сечения по диаметру.
 * Все числа скопированы из /mnt/agents/output/info.md (§10–§11).
 * Проверено 31.10.2026.
 */

/** Точка «сечение → погонное сопротивление» при 20 °C. */
export interface ResistancePoint {
  /** Сечение жилы, мм² */
  section: number;
  /** Погонное сопротивление при 20 °C, Ом/км */
  ohmPerKm: number;
}

/**
 * ГОСТ 22483-2012 (МЭК 60228): медные жилы класс 1–2, сопротивление при 20 °C, Ом/км.
 * Проверено 31.10.2026.
 */
export const GOST_22483_COPPER_RESISTANCE: ResistancePoint[] = [
  { section: 0.5, ohmPerKm: 36.0 },
  { section: 0.75, ohmPerKm: 24.5 },
  { section: 1, ohmPerKm: 18.1 },
  { section: 1.5, ohmPerKm: 12.1 },
  { section: 2.5, ohmPerKm: 7.41 },
  { section: 4, ohmPerKm: 4.61 },
  { section: 6, ohmPerKm: 3.08 },
  { section: 10, ohmPerKm: 1.83 },
  { section: 16, ohmPerKm: 1.15 },
  { section: 25, ohmPerKm: 0.727 },
  { section: 35, ohmPerKm: 0.524 },
  { section: 50, ohmPerKm: 0.387 },
  { section: 70, ohmPerKm: 0.268 },
  { section: 95, ohmPerKm: 0.193 },
  { section: 120, ohmPerKm: 0.153 },
  { section: 150, ohmPerKm: 0.124 },
  { section: 185, ohmPerKm: 0.0991 },
  { section: 240, ohmPerKm: 0.0754 },
];

/**
 * ГОСТ 22483-2012 (МЭК 60228): алюминиевые жилы, сопротивление при 20 °C, Ом/км.
 * Проверено 31.10.2026.
 */
export const GOST_22483_ALUMINIUM_RESISTANCE: ResistancePoint[] = [
  { section: 2.5, ohmPerKm: 12.1 },
  { section: 4, ohmPerKm: 7.41 },
  { section: 6, ohmPerKm: 4.61 },
  { section: 10, ohmPerKm: 3.08 },
  { section: 16, ohmPerKm: 1.91 },
  { section: 25, ohmPerKm: 1.2 },
  { section: 35, ohmPerKm: 0.868 },
  { section: 50, ohmPerKm: 0.641 },
  { section: 70, ohmPerKm: 0.443 },
  { section: 95, ohmPerKm: 0.32 },
  { section: 120, ohmPerKm: 0.253 },
  { section: 150, ohmPerKm: 0.206 },
  { section: 185, ohmPerKm: 0.164 },
  { section: 240, ohmPerKm: 0.125 },
];

/**
 * Коэффициент 1,5 к сопротивлению при 20 °C для расчёта петли фаза-нуль —
 * запас на нагрев и переходные сопротивления (практика по ПУЭ 1.7.79).
 * Проверено 31.10.2026.
 */
export const PHASE_ZERO_HEATING_FACTOR = 1.5;

/**
 * Типовой диапазон внешнего сопротивления Z_тр (петля фаза-нуль), Ом —
 * вводится пользователем. Проверено 31.10.2026.
 */
export const PHASE_ZERO_TRANSFORMER_IMPEDANCE_OHM = {
  min: 0.05,
  max: 0.6,
} as const;

/** Номинальные диаметры монолитных медных жил (контроль штангенциркулем). */
export interface NominalDiameterPoint {
  /** Номинальное сечение, мм² */
  section: number;
  /** Номинальный диаметр моножилы (класс 1), мм */
  diameterMm: number;
}

/**
 * Номинальные диаметры монолитных медных жил (info.md §11): S = π·d²/4.
 * Проверено 31.10.2026.
 */
export const NOMINAL_CORE_DIAMETERS_MM: NominalDiameterPoint[] = [
  { section: 1.5, diameterMm: 1.38 },
  { section: 2.5, diameterMm: 1.78 },
  { section: 4, diameterMm: 2.25 },
  { section: 6, diameterMm: 2.76 },
  { section: 10, diameterMm: 3.57 },
];

/**
 * Пороги занижения фактического сечения (info.md §11): > 10 % — предупреждение;
 * > 20 % — опасно, кабель не соответствует ГОСТ 22483-2012. Проверено 31.10.2026.
 */
export const SECTION_UNDERSTATEMENT_THRESHOLDS = {
  /** Свыше 10 % — предупреждение */
  warningFraction: 0.1,
  /** Свыше 20 % — опасно, несоответствие ГОСТ 22483-2012 */
  dangerFraction: 0.2,
} as const;
