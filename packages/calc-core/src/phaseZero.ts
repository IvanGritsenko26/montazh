/**
 * Петля «фаза-нуль»: сопротивление петли, ток однофазного КЗ и проверка,
 * отключит ли автомат КЗ за 0,4 с (ПУЭ 1.7.79); иначе — обязательное УЗО (ПУЭ 7.1.72).
 *
 * Модель (info.md §13):
 *   Z_линии = 2·L·R0·1,5 / 1000  (Ом) — фаза+нуль, коэффициент 1,5 на нагрев и переходные
 *   Z_п     = Z_линии + Z_внеш   (трансформатор и питающая сеть, ввод пользователя)
 *   I_кз    = U_ф / Z_п          (U_ф = 220 В)
 *   Проверка: I_кз ≥ верхняя граница ЭМ-расцепителя (B: 5·In, C: 10·In, D: 20·In)
 *
 * Все числа — только из src/data/norms (info.md §7, §8, §10, §13).
 */
import {
  BREAKER_CURVES,
  BREAKER_RATINGS_A,
  GOST_22483_ALUMINIUM_RESISTANCE,
  GOST_22483_COPPER_RESISTANCE,
  PHASE_ZERO_HEATING_FACTOR,
  PHASE_ZERO_TRANSFORMER_IMPEDANCE_OHM,
  PUE_1_7_79_DISCONNECT_TIMES_S,
  type ResistancePoint,
} from '@montazh/norms-data';

/** Материал жилы. */
export type ConductorMaterial = 'Cu' | 'Al';

/** Буква характеристики мгновенного расцепления. */
export type CurveLetter = 'B' | 'C' | 'D';

/** Фазное напряжение сети, В (info.md §13). */
export const PHASE_ZERO_VOLTAGE_V = 220;

/** Входные данные расчёта петли фаза-нуль. */
export interface PhaseZeroInput {
  /** Длина линии от автомата до самой удалённой точки, м */
  lengthM: number;
  /** Сечение жилы, мм² (должно присутствовать в таблице ГОСТ 22483-2012) */
  sectionMm2: number;
  /** Материал жилы */
  material: ConductorMaterial;
  /** Номинал автомата, А */
  breakerRatingA: number;
  /** Кривая мгновенного расцепления */
  curve: CurveLetter;
  /** Сопротивление внешней цепи Z_тр (трансформатор + питающая сеть), Ом */
  zExternalOhm: number;
}

/** Вариант «увеличить сечение» — ближайшее сечение, при котором проверка проходит. */
export interface BiggerSectionSuggestion {
  sectionMm2: number;
  zTotalOhm: number;
  iScA: number;
}

/** Вариант «снизить номинал/кривую» — наибольший автомат, который проходит проверку. */
export interface SofterBreakerSuggestion {
  ratingA: number;
  curve: CurveLetter;
  requiredIscA: number;
}

/** Предложения при невыполнении проверки. */
export interface PhaseZeroSuggestions {
  biggerSection?: BiggerSectionSuggestion;
  softerBreaker?: SofterBreakerSuggestion;
  /** УЗО обязательно по ПУЭ 7.1.72, если автомат не обеспечивает отключение за 0,4 с */
  rcdRequired: boolean;
}

/** Результат расчёта петли фаза-нуль. */
export interface PhaseZeroResult {
  /** Погонное сопротивление жилы при 20 °C, Ом/км (ГОСТ 22483-2012) */
  r0OhmPerKm: number;
  /** Коэффициент на нагрев и переходные сопротивления (1,5) */
  heatingFactor: number;
  /** Сопротивление линии (фаза+нуль), Ом */
  zLineOhm: number;
  /** Полное сопротивление петли с учётом внешней цепи, Ом */
  zTotalOhm: number;
  /** Ток однофазного КЗ, А */
  iScA: number;
  /** Требуемый минимум: верхняя граница ЭМ-расцепителя (кратность·In), А */
  requiredIscA: number;
  /** Запас относительно требования, % (отрицательный — не проходит) */
  marginPercent: number;
  /** Нормируемое время отключения для цепей 220 В, с (ПУЭ 1.7.79) */
  disconnectTimeS: number;
  /** true — автомат отключит КЗ мгновенно */
  passes: boolean;
  status: 'ok' | 'danger';
  suggestions?: PhaseZeroSuggestions;
}

/** Таблица сопротивлений по материалу жилы. */
export function resistanceTable(material: ConductorMaterial): ResistancePoint[] {
  return material === 'Cu' ? GOST_22483_COPPER_RESISTANCE : GOST_22483_ALUMINIUM_RESISTANCE;
}

/** Погонное сопротивление жилы, Ом/км. Бросает ошибку для сечения вне таблицы. */
export function findR0(material: ConductorMaterial, sectionMm2: number): number {
  const point = resistanceTable(material).find((p) => p.section === sectionMm2);
  if (!point) {
    throw new Error(
      `Сечение ${sectionMm2} мм² (${material}) отсутствует в таблице ГОСТ 22483-2012`,
    );
  }
  return point.ohmPerKm;
}

/** Кривая расцепления по букве. */
export function findCurve(curve: CurveLetter) {
  const found = BREAKER_CURVES.find((c) => c.curve === curve);
  if (!found) throw new Error(`Неизвестная кривая расцепления: ${curve}`);
  return found;
}

/** Сопротивление петли и ток КЗ для произвольного сечения (внутренний помощник). */
function loopAt(
  material: ConductorMaterial,
  sectionMm2: number,
  lengthM: number,
  zExternalOhm: number,
): { r0: number; zLine: number; zTotal: number; iSc: number } {
  const r0 = findR0(material, sectionMm2);
  const zLine = (2 * lengthM * r0 * PHASE_ZERO_HEATING_FACTOR) / 1000;
  const zTotal = zLine + zExternalOhm;
  return { r0, zLine, zTotal, iSc: PHASE_ZERO_VOLTAGE_V / zTotal };
}

/**
 * Расчёт петли фаза-нуль и проверка мгновенного расцепления автомата.
 * Условие мгновенного отключения: I_кз ≥ верхняя граница зоны ЭМ-расцепителя.
 */
export function calcPhaseZero(input: PhaseZeroInput): PhaseZeroResult {
  const { lengthM, sectionMm2, material, breakerRatingA, curve, zExternalOhm } = input;
  if (!(lengthM > 0)) throw new Error('Длина линии должна быть больше нуля');
  if (!(zExternalOhm >= 0)) throw new Error('Z_внеш не может быть отрицательным');

  const curveDef = findCurve(curve);
  const requiredIscA = curveDef.maxMultiple * breakerRatingA;

  const { r0, zLine, zTotal, iSc } = loopAt(material, sectionMm2, lengthM, zExternalOhm);

  const passes = iSc >= requiredIscA;
  const marginPercent = (iSc / requiredIscA - 1) * 100;

  const result: PhaseZeroResult = {
    r0OhmPerKm: r0,
    heatingFactor: PHASE_ZERO_HEATING_FACTOR,
    zLineOhm: zLine,
    zTotalOhm: zTotal,
    iScA: iSc,
    requiredIscA,
    marginPercent,
    disconnectTimeS: PUE_1_7_79_DISCONNECT_TIMES_S.socket230V,
    passes,
    status: passes ? 'ok' : 'danger',
  };

  if (!passes) {
    result.suggestions = buildSuggestions(input, requiredIscA);
  }
  return result;
}

/** Подбор вариантов исправления: сечение побольше и/или автомат помягче. */
function buildSuggestions(input: PhaseZeroInput, requiredIscA: number): PhaseZeroSuggestions {
  const { material, sectionMm2, lengthM, zExternalOhm, breakerRatingA, curve } = input;

  // 1. Ближайшее большее сечение того же металла, при котором I_кз проходит
  const table = resistanceTable(material)
    .map((p) => p.section)
    .filter((s) => s > sectionMm2)
    .sort((a, b) => a - b);
  let biggerSection: BiggerSectionSuggestion | undefined;
  for (const s of table) {
    const at = loopAt(material, s, lengthM, zExternalOhm);
    if (at.iSc >= requiredIscA) {
      biggerSection = { sectionMm2: s, zTotalOhm: at.zTotal, iScA: at.iSc };
      break;
    }
  }

  // 2. Наиболее «мягкий» автомат, который пройдёт проверку при том же кабеле.
  //    Сначала — тот же буквенный ряд с меньшим номиналом, затем более ранние кривые (C→B).
  const iSc = loopAt(material, sectionMm2, lengthM, zExternalOhm).iSc;
  const combos: SofterBreakerSuggestion[] = [];
  const curveOrder: CurveLetter[] = ['B', 'C', 'D'];
  for (const c of curveOrder) {
    const def = findCurve(c);
    // Менять кривую имеет смысл только в сторону меньших кратностей
    if (def.minMultiple > findCurve(curve).minMultiple) continue;
    for (const rating of BREAKER_RATINGS_A) {
      if (rating > breakerRatingA) continue;
      const req = def.maxMultiple * rating;
      if (req <= iSc) combos.push({ ratingA: rating, curve: c, requiredIscA: req });
    }
  }
  // Наибольший допустимый порог отключения = максимально близкий к исходному автомат
  combos.sort((a, b) => b.requiredIscA - a.requiredIscA);
  const softerBreaker = combos[0];

  return {
    biggerSection,
    softerBreaker,
    rcdRequired: true,
  };
}

/** Типовой диапазон внешнего сопротивления (для подсказки в UI), Ом. */
export const Z_EXTERNAL_HINT_OHM = PHASE_ZERO_TRANSFORMER_IMPEDANCE_OHM;
