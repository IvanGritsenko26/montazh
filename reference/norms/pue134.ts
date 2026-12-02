/**
 * ПУЭ 7 изд., глава 1.3 — допустимые длительные токи и поправочные коэффициенты.
 * Все числа скопированы из /mnt/agents/output/info.md (§1–§6).
 * Условия таблиц: жилы +65 °C, воздух +25 °C, земля +15 °C (п. 1.3.10).
 * Проверено 31.10.2026.
 */

/** Строка таблицы ПУЭ 1.3.4/1.3.5: токи (А) по способам прокладки; null — в ПУЭ прочерк. */
export interface WireCurrentRow {
  /** Сечение жилы, мм² */
  section: number;
  /** Открыто */
  open: number | null;
  /** Два одножильных в трубе */
  twoSingleInTube: number | null;
  /** Три одножильных в трубе */
  threeSingleInTube: number | null;
  /** Четыре одножильных в трубе */
  fourSingleInTube: number | null;
  /** Один двухжильный в трубе */
  oneTwoCoreInTube: number | null;
  /** Один трёхжильный в трубе */
  oneThreeCoreInTube: number | null;
}

/**
 * Таблица 1.3.4 ПУЭ — провода и шнуры с медными жилами (ПВХ/резина).
 * Колонки: [открыто, два одножильных, три одножильных, четыре одножильных, один двухжильный, один трёхжильный].
 * Проверено 31.10.2026.
 */
export const PUE_1_3_4_COPPER_WIRE: WireCurrentRow[] = [
  { section: 0.5, open: 11, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 0.75, open: 15, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 1, open: 17, twoSingleInTube: 16, threeSingleInTube: 15, fourSingleInTube: 14, oneTwoCoreInTube: 15, oneThreeCoreInTube: 14 },
  { section: 1.2, open: 20, twoSingleInTube: 18, threeSingleInTube: 16, fourSingleInTube: 15, oneTwoCoreInTube: 16, oneThreeCoreInTube: 14.5 },
  { section: 1.5, open: 23, twoSingleInTube: 19, threeSingleInTube: 17, fourSingleInTube: 16, oneTwoCoreInTube: 18, oneThreeCoreInTube: 15 },
  { section: 2, open: 26, twoSingleInTube: 24, threeSingleInTube: 22, fourSingleInTube: 20, oneTwoCoreInTube: 23, oneThreeCoreInTube: 19 },
  { section: 2.5, open: 30, twoSingleInTube: 27, threeSingleInTube: 25, fourSingleInTube: 25, oneTwoCoreInTube: 25, oneThreeCoreInTube: 21 },
  { section: 3, open: 34, twoSingleInTube: 32, threeSingleInTube: 28, fourSingleInTube: 26, oneTwoCoreInTube: 28, oneThreeCoreInTube: 24 },
  { section: 4, open: 41, twoSingleInTube: 38, threeSingleInTube: 35, fourSingleInTube: 30, oneTwoCoreInTube: 32, oneThreeCoreInTube: 27 },
  { section: 5, open: 46, twoSingleInTube: 42, threeSingleInTube: 39, fourSingleInTube: 34, oneTwoCoreInTube: 37, oneThreeCoreInTube: 31 },
  { section: 6, open: 50, twoSingleInTube: 46, threeSingleInTube: 42, fourSingleInTube: 40, oneTwoCoreInTube: 40, oneThreeCoreInTube: 34 },
  { section: 8, open: 62, twoSingleInTube: 54, threeSingleInTube: 51, fourSingleInTube: 46, oneTwoCoreInTube: 48, oneThreeCoreInTube: 43 },
  { section: 10, open: 80, twoSingleInTube: 70, threeSingleInTube: 60, fourSingleInTube: 50, oneTwoCoreInTube: 55, oneThreeCoreInTube: 50 },
  { section: 16, open: 100, twoSingleInTube: 85, threeSingleInTube: 80, fourSingleInTube: 75, oneTwoCoreInTube: 80, oneThreeCoreInTube: 70 },
  { section: 25, open: 140, twoSingleInTube: 115, threeSingleInTube: 100, fourSingleInTube: 90, oneTwoCoreInTube: 100, oneThreeCoreInTube: 85 },
  { section: 35, open: 170, twoSingleInTube: 135, threeSingleInTube: 125, fourSingleInTube: 115, oneTwoCoreInTube: 125, oneThreeCoreInTube: 100 },
  { section: 50, open: 215, twoSingleInTube: 185, threeSingleInTube: 170, fourSingleInTube: 150, oneTwoCoreInTube: 160, oneThreeCoreInTube: 135 },
  { section: 70, open: 270, twoSingleInTube: 225, threeSingleInTube: 210, fourSingleInTube: 185, oneTwoCoreInTube: 195, oneThreeCoreInTube: 175 },
  { section: 95, open: 330, twoSingleInTube: 275, threeSingleInTube: 255, fourSingleInTube: 225, oneTwoCoreInTube: 245, oneThreeCoreInTube: 215 },
  { section: 120, open: 385, twoSingleInTube: 315, threeSingleInTube: 290, fourSingleInTube: 260, oneTwoCoreInTube: 295, oneThreeCoreInTube: 250 },
  { section: 150, open: 440, twoSingleInTube: 360, threeSingleInTube: 330, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 185, open: 510, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 240, open: 605, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 300, open: 695, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 400, open: 830, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
];

/**
 * Таблица 1.3.5 ПУЭ — провода с алюминиевыми жилами (ПВХ/резина). Колонки те же, что у 1.3.4.
 * Проверено 31.10.2026.
 */
export const PUE_1_3_5_ALUMINIUM_WIRE: WireCurrentRow[] = [
  { section: 2, open: 21, twoSingleInTube: 19, threeSingleInTube: 18, fourSingleInTube: 15, oneTwoCoreInTube: 17, oneThreeCoreInTube: 14 },
  { section: 2.5, open: 24, twoSingleInTube: 20, threeSingleInTube: 19, fourSingleInTube: 19, oneTwoCoreInTube: 19, oneThreeCoreInTube: 16 },
  { section: 3, open: 27, twoSingleInTube: 24, threeSingleInTube: 22, fourSingleInTube: 21, oneTwoCoreInTube: 22, oneThreeCoreInTube: 18 },
  { section: 4, open: 32, twoSingleInTube: 28, threeSingleInTube: 28, fourSingleInTube: 23, oneTwoCoreInTube: 25, oneThreeCoreInTube: 21 },
  { section: 5, open: 36, twoSingleInTube: 32, threeSingleInTube: 30, fourSingleInTube: 27, oneTwoCoreInTube: 28, oneThreeCoreInTube: 24 },
  { section: 6, open: 39, twoSingleInTube: 36, threeSingleInTube: 32, fourSingleInTube: 30, oneTwoCoreInTube: 31, oneThreeCoreInTube: 26 },
  { section: 8, open: 46, twoSingleInTube: 43, threeSingleInTube: 40, fourSingleInTube: 37, oneTwoCoreInTube: 38, oneThreeCoreInTube: 32 },
  { section: 10, open: 60, twoSingleInTube: 50, threeSingleInTube: 47, fourSingleInTube: 39, oneTwoCoreInTube: 42, oneThreeCoreInTube: 38 },
  { section: 16, open: 75, twoSingleInTube: 60, threeSingleInTube: 60, fourSingleInTube: 55, oneTwoCoreInTube: 60, oneThreeCoreInTube: 55 },
  { section: 25, open: 105, twoSingleInTube: 85, threeSingleInTube: 80, fourSingleInTube: 70, oneTwoCoreInTube: 75, oneThreeCoreInTube: 65 },
  { section: 35, open: 130, twoSingleInTube: 100, threeSingleInTube: 95, fourSingleInTube: 85, oneTwoCoreInTube: 95, oneThreeCoreInTube: 75 },
  { section: 50, open: 165, twoSingleInTube: 140, threeSingleInTube: 130, fourSingleInTube: 120, oneTwoCoreInTube: 125, oneThreeCoreInTube: 105 },
  { section: 70, open: 210, twoSingleInTube: 175, threeSingleInTube: 165, fourSingleInTube: 140, oneTwoCoreInTube: 150, oneThreeCoreInTube: 135 },
  { section: 95, open: 255, twoSingleInTube: 215, threeSingleInTube: 200, fourSingleInTube: 175, oneTwoCoreInTube: 190, oneThreeCoreInTube: 165 },
  { section: 120, open: 295, twoSingleInTube: 245, threeSingleInTube: 220, fourSingleInTube: 200, oneTwoCoreInTube: 230, oneThreeCoreInTube: 190 },
  { section: 150, open: 340, twoSingleInTube: 275, threeSingleInTube: 255, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 185, open: 390, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 240, open: 465, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 300, open: 535, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
  { section: 400, open: 645, twoSingleInTube: null, threeSingleInTube: null, fourSingleInTube: null, oneTwoCoreInTube: null, oneThreeCoreInTube: null },
];

/** Строка таблицы ПУЭ 1.3.6/1.3.7 — кабели до 1 кВ; null — прочерк. */
export interface CableCurrentRow {
  /** Сечение жилы, мм² */
  section: number;
  /** Одножильные в воздухе */
  singleInAir: number | null;
  /** Двухжильные в воздухе */
  twoCoreInAir: number | null;
  /** Двухжильные в земле */
  twoCoreInGround: number | null;
  /** Трёхжильные в воздухе */
  threeCoreInAir: number | null;
  /** Трёхжильные в земле */
  threeCoreInGround: number | null;
}

/**
 * Таблица 1.3.6 ПУЭ — кабели с медными жилами до 1 кВ.
 * Колонки: [одножильные в воздухе, двухжильные в воздухе, двухжильные в земле, трёхжильные в воздухе, трёхжильные в земле].
 * Проверено 31.10.2026.
 */
export const PUE_1_3_6_COPPER_CABLE: CableCurrentRow[] = [
  { section: 1.5, singleInAir: 23, twoCoreInAir: 19, twoCoreInGround: 33, threeCoreInAir: 19, threeCoreInGround: 27 },
  { section: 2.5, singleInAir: 30, twoCoreInAir: 27, twoCoreInGround: 44, threeCoreInAir: 25, threeCoreInGround: 38 },
  { section: 4, singleInAir: 41, twoCoreInAir: 38, twoCoreInGround: 55, threeCoreInAir: 35, threeCoreInGround: 49 },
  { section: 6, singleInAir: 50, twoCoreInAir: 50, twoCoreInGround: 70, threeCoreInAir: 42, threeCoreInGround: 60 },
  { section: 10, singleInAir: 80, twoCoreInAir: 70, twoCoreInGround: 105, threeCoreInAir: 55, threeCoreInGround: 90 },
  { section: 16, singleInAir: 100, twoCoreInAir: 90, twoCoreInGround: 135, threeCoreInAir: 75, threeCoreInGround: 115 },
  { section: 25, singleInAir: 140, twoCoreInAir: 115, twoCoreInGround: 175, threeCoreInAir: 95, threeCoreInGround: 150 },
  { section: 35, singleInAir: 170, twoCoreInAir: 140, twoCoreInGround: 210, threeCoreInAir: 120, threeCoreInGround: 180 },
  { section: 50, singleInAir: 215, twoCoreInAir: 175, twoCoreInGround: 265, threeCoreInAir: 145, threeCoreInGround: 225 },
  { section: 70, singleInAir: 270, twoCoreInAir: 215, twoCoreInGround: 320, threeCoreInAir: 180, threeCoreInGround: 275 },
  { section: 95, singleInAir: 325, twoCoreInAir: 260, twoCoreInGround: 385, threeCoreInAir: 220, threeCoreInGround: 330 },
  { section: 120, singleInAir: 385, twoCoreInAir: 300, twoCoreInGround: 445, threeCoreInAir: 260, threeCoreInGround: 385 },
  { section: 150, singleInAir: 440, twoCoreInAir: 350, twoCoreInGround: 505, threeCoreInAir: 305, threeCoreInGround: 435 },
  { section: 185, singleInAir: 510, twoCoreInAir: 405, twoCoreInGround: 570, threeCoreInAir: 350, threeCoreInGround: 500 },
  { section: 240, singleInAir: 605, twoCoreInAir: null, twoCoreInGround: null, threeCoreInAir: null, threeCoreInGround: null },
];

/**
 * Таблица 1.3.7 ПУЭ — кабели с алюминиевыми жилами до 1 кВ. Колонки те же, что у 1.3.6.
 * Для четырёхжильных кабелей с пластмассовой изоляцией — коэффициент 0,92 к трёхжильным.
 * Проверено 31.10.2026.
 */
export const PUE_1_3_7_ALUMINIUM_CABLE: CableCurrentRow[] = [
  { section: 2.5, singleInAir: 23, twoCoreInAir: 21, twoCoreInGround: 34, threeCoreInAir: 19, threeCoreInGround: 29 },
  { section: 4, singleInAir: 31, twoCoreInAir: 29, twoCoreInGround: 42, threeCoreInAir: 27, threeCoreInGround: 38 },
  { section: 6, singleInAir: 38, twoCoreInAir: 38, twoCoreInGround: 55, threeCoreInAir: 32, threeCoreInGround: 46 },
  { section: 10, singleInAir: 60, twoCoreInAir: 55, twoCoreInGround: 80, threeCoreInAir: 42, threeCoreInGround: 70 },
  { section: 16, singleInAir: 75, twoCoreInAir: 70, twoCoreInGround: 105, threeCoreInAir: 60, threeCoreInGround: 90 },
  { section: 25, singleInAir: 105, twoCoreInAir: 90, twoCoreInGround: 135, threeCoreInAir: 75, threeCoreInGround: 115 },
  { section: 35, singleInAir: 130, twoCoreInAir: 105, twoCoreInGround: 160, threeCoreInAir: 90, threeCoreInGround: 140 },
  { section: 50, singleInAir: 165, twoCoreInAir: 135, twoCoreInGround: 205, threeCoreInAir: 110, threeCoreInGround: 175 },
  { section: 70, singleInAir: 210, twoCoreInAir: 165, twoCoreInGround: 245, threeCoreInAir: 140, threeCoreInGround: 210 },
  { section: 95, singleInAir: 250, twoCoreInAir: 200, twoCoreInGround: 295, threeCoreInAir: 170, threeCoreInGround: 255 },
  { section: 120, singleInAir: 295, twoCoreInAir: 230, twoCoreInGround: 340, threeCoreInAir: 200, threeCoreInGround: 295 },
  { section: 150, singleInAir: 340, twoCoreInAir: 270, twoCoreInGround: 390, threeCoreInAir: 235, threeCoreInGround: 335 },
  { section: 185, singleInAir: 390, twoCoreInAir: 310, twoCoreInGround: 440, threeCoreInAir: 270, threeCoreInGround: 385 },
  { section: 240, singleInAir: 465, twoCoreInAir: null, twoCoreInGround: null, threeCoreInAir: null, threeCoreInGround: null },
];

/**
 * Коэффициент 0,92 к токам трёхжильных — для четырёхжильных кабелей с пластмассовой
 * изоляцией (примечание к табл. 1.3.7 ПУЭ). Проверено 31.10.2026.
 */
export const PUE_1_3_7_FOUR_CORE_FACTOR = 0.92;

/** Строка таблицы 1.3.12 ПУЭ — снижающие коэффициенты при прокладке в коробах пучками. */
export interface BundleDeratingRow {
  /** Способ прокладки */
  arrangement: 'multilayer' | 'single-layer';
  /** Число одножильных проводов (подпись диапазона из таблицы) */
  singleCoreCount: string;
  /** Число многожильных проводов (подпись диапазона из таблицы) */
  multiCoreCount: string;
  /** Коэффициент для групп с k_исп ≤ 0,7; null — прочерк в ПУЭ */
  factorLowUtilization: number | null;
  /** Коэффициент при k_исп > 0,7; null — прочерк в ПУЭ */
  factorHighUtilization: number | null;
}

/**
 * Таблица 1.3.12 ПУЭ — снижающие коэффициенты для проводов и кабелей,
 * прокладываемых в коробах пучками. Проверено 31.10.2026.
 */
export const PUE_1_3_12_BUNDLE_DERATING: BundleDeratingRow[] = [
  { arrangement: 'multilayer', singleCoreCount: '—', multiCoreCount: 'до 4', factorLowUtilization: 1.0, factorHighUtilization: null },
  { arrangement: 'multilayer', singleCoreCount: '2', multiCoreCount: '5–6', factorLowUtilization: 0.85, factorHighUtilization: null },
  { arrangement: 'multilayer', singleCoreCount: '3–9', multiCoreCount: '7–9', factorLowUtilization: 0.75, factorHighUtilization: null },
  { arrangement: 'multilayer', singleCoreCount: '10–11', multiCoreCount: '10–11', factorLowUtilization: 0.7, factorHighUtilization: null },
  { arrangement: 'multilayer', singleCoreCount: '12–14', multiCoreCount: '12–14', factorLowUtilization: 0.65, factorHighUtilization: null },
  { arrangement: 'multilayer', singleCoreCount: '15–18', multiCoreCount: '15–18', factorLowUtilization: 0.6, factorHighUtilization: null },
  { arrangement: 'single-layer', singleCoreCount: '2–4', multiCoreCount: '2–4', factorLowUtilization: null, factorHighUtilization: 0.67 },
  { arrangement: 'single-layer', singleCoreCount: '5', multiCoreCount: '5', factorLowUtilization: null, factorHighUtilization: 0.6 },
];

/** Точка поправки на температуру среды (таблица 1.3.3 ПУЭ). */
export interface TempCorrectionPoint {
  /** Температура среды, °C */
  ambient: number;
  /** Поправочный коэффициент */
  factor: number;
}

/**
 * Таблица 1.3.3 ПУЭ — поправки на температуру среды для жил с нормированной
 * температурой 65 °C (ПВХ), условная температура среды 25 °C. Проверено 31.10.2026.
 */
export const PUE_1_3_3_TEMP_CORRECTION_65C: TempCorrectionPoint[] = [
  { ambient: -5, factor: 1.32 },
  { ambient: 0, factor: 1.27 },
  { ambient: 5, factor: 1.22 },
  { ambient: 10, factor: 1.17 },
  { ambient: 15, factor: 1.12 },
  { ambient: 20, factor: 1.06 },
  { ambient: 25, factor: 1.0 },
  { ambient: 30, factor: 0.94 },
  { ambient: 35, factor: 0.87 },
  { ambient: 40, factor: 0.79 },
  { ambient: 45, factor: 0.71 },
  { ambient: 50, factor: 0.61 },
];

/**
 * Таблица 1.3.3 ПУЭ — поправки на температуру среды для жил 70 °C
 * (сшитый полиэтилен и др.), условная температура среды 25 °C. Проверено 31.10.2026.
 */
export const PUE_1_3_3_TEMP_CORRECTION_70C: TempCorrectionPoint[] = [
  { ambient: -5, factor: 1.29 },
  { ambient: 0, factor: 1.24 },
  { ambient: 5, factor: 1.2 },
  { ambient: 10, factor: 1.15 },
  { ambient: 15, factor: 1.11 },
  { ambient: 20, factor: 1.05 },
  { ambient: 25, factor: 1.0 },
  { ambient: 30, factor: 0.94 },
  { ambient: 35, factor: 0.88 },
  { ambient: 40, factor: 0.81 },
  { ambient: 45, factor: 0.74 },
  { ambient: 50, factor: 0.67 },
];

/**
 * Условия таблиц ПУЭ 1.3.4–1.3.7 (п. 1.3.10): жилы +65 °C, воздух +25 °C, земля +15 °C.
 * Проверено 31.10.2026.
 */
export const PUE_1_3_10_TABLE_CONDITIONS = {
  coreTempC: 65,
  airTempC: 25,
  groundTempC: 15,
} as const;
