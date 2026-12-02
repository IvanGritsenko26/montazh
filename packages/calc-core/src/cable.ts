/**
 * Расчётное ядро: выбор сечения кабеля/провода по длительно допустимому току.
 *
 * Нормативная база (все числа — из src/data/norms, источник info.md):
 * - ПУЭ 7 изд., табл. 1.3.4–1.3.7 — длительно допустимые токи I_Z;
 * - ПУЭ, табл. 1.3.3 — поправка на температуру среды k_т;
 * - ПУЭ, табл. 1.3.12 — снижающий коэффициент при пучковой прокладке k_пучка;
 * - ГОСТ Р 50571.4.43-2012, п. 433.1 — координация I_B ≤ I_n ≤ I_Z;
 * - ПУЭ 3.1.4 — автомат защищает кабель, а не нагрузку;
 * - ГОСТ IEC 60898-1-2020 — ряд номиналов автоматов 6–63 А.
 */

import {
  PUE_1_3_3_TEMP_CORRECTION_65C,
  PUE_1_3_3_TEMP_CORRECTION_70C,
  PUE_1_3_4_COPPER_WIRE,
  PUE_1_3_5_ALUMINIUM_WIRE,
  PUE_1_3_6_COPPER_CABLE,
  PUE_1_3_7_ALUMINIUM_CABLE,
  PUE_1_3_12_BUNDLE_DERATING,
  BREAKER_RATINGS_A,
  type CableCurrentRow,
  type WireCurrentRow,
} from '@montazh/norms-data';
import { SQRT3, fmt, fmtK, fmtSection, type EngineStatus, type EngineStep } from './common';

export type PhaseCount = 1 | 3;
export type ConductorMaterial = 'cu' | 'al';
export type LineKind = 'wire' | 'cable';

/** Колонки таблиц 1.3.4/1.3.5 (провода). */
export type WireColumn =
  | 'open'
  | 'twoSingleInTube'
  | 'threeSingleInTube'
  | 'fourSingleInTube'
  | 'oneTwoCoreInTube'
  | 'oneThreeCoreInTube';

/** Колонки таблиц 1.3.6/1.3.7 (кабели). */
export type CableColumn =
  | 'singleInAir'
  | 'twoCoreInAir'
  | 'twoCoreInGround'
  | 'threeCoreInAir'
  | 'threeCoreInGround';

export type InstallationColumn = WireColumn | CableColumn;

/** Способ прокладки для UI: подпись + привязка к типу линии и колонке таблицы. */
export interface InstallationOption {
  /** Устойчивый ключ варианта */
  id: string;
  /** Подпись в интерфейсе */
  label: string;
  /** Тип линии, к которому применим вариант */
  kind: LineKind;
  /** Колонка таблицы ПУЭ */
  column: InstallationColumn;
  /** Таблица-источник */
  tableLabel: string;
}

/** Варианты способов прокладки (порядок — как в дизайне calc-cable.md). */
export const INSTALLATION_OPTIONS: InstallationOption[] = [
  { id: 'wire-open', label: 'Открыто (в воздухе)', kind: 'wire', column: 'open', tableLabel: 'табл. 1.3.4/1.3.5' },
  { id: 'wire-one-three-tube', label: 'В трубе / штробе — один трёхжильный', kind: 'wire', column: 'oneThreeCoreInTube', tableLabel: 'табл. 1.3.4/1.3.5' },
  { id: 'wire-one-two-tube', label: 'В трубе — один двухжильный', kind: 'wire', column: 'oneTwoCoreInTube', tableLabel: 'табл. 1.3.4/1.3.5' },
  { id: 'wire-two-single-tube', label: 'Два одножильных в трубе', kind: 'wire', column: 'twoSingleInTube', tableLabel: 'табл. 1.3.4/1.3.5' },
  { id: 'wire-three-single-tube', label: 'Три одножильных в трубе', kind: 'wire', column: 'threeSingleInTube', tableLabel: 'табл. 1.3.4/1.3.5' },
  { id: 'wire-four-single-tube', label: 'Четыре одножильных в трубе', kind: 'wire', column: 'fourSingleInTube', tableLabel: 'табл. 1.3.4/1.3.5' },
  { id: 'cable-three-air', label: 'Кабель в воздухе — трёхжильный', kind: 'cable', column: 'threeCoreInAir', tableLabel: 'табл. 1.3.6/1.3.7' },
  { id: 'cable-two-air', label: 'Кабель в воздухе — двухжильный', kind: 'cable', column: 'twoCoreInAir', tableLabel: 'табл. 1.3.6/1.3.7' },
  { id: 'cable-single-air', label: 'Кабель в воздухе — одножильные', kind: 'cable', column: 'singleInAir', tableLabel: 'табл. 1.3.6/1.3.7' },
  { id: 'cable-two-ground', label: 'Кабель в земле — двухжильный', kind: 'cable', column: 'twoCoreInGround', tableLabel: 'табл. 1.3.6/1.3.7' },
  { id: 'cable-three-ground', label: 'Кабель в земле — трёхжильный', kind: 'cable', column: 'threeCoreInGround', tableLabel: 'табл. 1.3.6/1.3.7' },
];

export interface CableInput {
  /** Режим ввода нагрузки: по мощности или по известному току */
  mode: 'power' | 'current';
  /** Мощность, кВт (при mode = 'power') */
  powerKw?: number;
  /** Ток нагрузки, А (при mode = 'current') */
  currentA?: number;
  /** Число фаз */
  phases: PhaseCount;
  /** Напряжение сети, В (по умолчанию 220 для 1ф, 380 для 3ф) */
  voltageV?: number;
  /** cos φ */
  cosPhi: number;
  /** Материал жилы */
  material: ConductorMaterial;
  /** Тип линии: провод (табл. 1.3.4/1.3.5) или кабель (табл. 1.3.6/1.3.7) */
  kind: LineKind;
  /** Колонка таблицы (способ прокладки) */
  column: InstallationColumn;
  /** Температура среды, °C (точки табл. 1.3.3: −5…+50 шаг 5; по умолчанию +25) */
  ambientC?: number;
  /** Число кабелей/проводов в пучке (1 — пучка нет, k = 1,00) */
  bundleCount?: number;
  /**
   * Тип жил в пучке для табл. 1.3.12: 'single' — одножильные, 'multi' — многожильные.
   * По умолчанию определяется из колонки прокладки.
   */
  bundleConductor?: 'single' | 'multi';
  /** Номинал автомата: 'auto' — подобрать по правилу I_B ≤ I_n ≤ I_Z, либо фиксированное значение из ряда */
  breakerA?: number | 'auto';
  /** Нормированная температура жил для поправки 1.3.3: 65 (ПВХ, по умолчанию) или 70 °C */
  insulationC?: 65 | 70;
}

export interface CableResult {
  /** Итоговый статус */
  status: EngineStatus;
  /** Расчётный ток нагрузки I_B, А */
  ib: number;
  /** Напряжение, принятое в расчёте, В */
  voltageV: number;
  /** Поправка на температуру среды (табл. 1.3.3) */
  kTemp: number;
  /** Снижающий коэффициент пучка (табл. 1.3.12) */
  kBundle: number;
  /** Суммарный коэффициент k_т · k_пучка */
  kTotal: number;
  /** Подобранное сечение, мм² (null — ни одно сечение таблицы не подходит) */
  sectionMm2: number | null;
  /** I_Z подобранного сечения по таблице без поправок, А */
  izTable: number | null;
  /** I_Z с поправками (I_Z · k_т · k_пучка), А */
  izCorrected: number | null;
  /** Подобранный/заданный номинал автомата, А (null — подобрать не удалось) */
  breakerA: number | null;
  /** Проверка координации I_B ≤ I_n ≤ I_Z (null — не проверялась) */
  coordinationOk: boolean | null;
  /** Сечение, которое вышло бы без поправок (для предупреждения о влиянии поправок) */
  sectionUncorrectedMm2: number | null;
  /** Ссылка на таблицу ПУЭ, использованную в расчёте */
  tableRef: { label: string; anchor: string };
  /** Текстовые предупреждения */
  warnings: string[];
  /** Пошаговое решение */
  steps: EngineStep[];
}

/** Возвращает строки таблицы ПУЭ по типу линии и материалу. */
export function getCurrentTable(
  kind: LineKind,
  material: ConductorMaterial,
): (WireCurrentRow | CableCurrentRow)[] {
  if (kind === 'wire') {
    return material === 'cu' ? PUE_1_3_4_COPPER_WIRE : PUE_1_3_5_ALUMINIUM_WIRE;
  }
  return material === 'cu' ? PUE_1_3_6_COPPER_CABLE : PUE_1_3_7_ALUMINIUM_CABLE;
}

/** Ссылка на норму для таблицы токов. */
export function getTableRef(kind: LineKind, material: ConductorMaterial): { label: string; anchor: string } {
  const table =
    kind === 'wire' ? (material === 'cu' ? '1.3.4' : '1.3.5') : material === 'cu' ? '1.3.6' : '1.3.7';
  return { label: `ПУЭ 7 изд., табл. ${table}`, anchor: `pue-${table.replace(/\./g, '-')}` };
}

/** Ток I_Z из строки таблицы по колонке прокладки; null — прочерк в ПУЭ. */
export function getColumnCurrent(
  row: WireCurrentRow | CableCurrentRow,
  column: InstallationColumn,
): number | null {
  return (row as unknown as Record<string, number | null>)[column] ?? null;
}

/**
 * Поправочный коэффициент на температуру среды (ПУЭ, табл. 1.3.3).
 * Принимает точки таблицы (−5…+50 °C шаг 5); промежуточные значения округляются
 * до ближайшей точки таблицы.
 */
export function getTempFactor(ambientC: number, insulationC: 65 | 70 = 65): number {
  const table = insulationC === 65 ? PUE_1_3_3_TEMP_CORRECTION_65C : PUE_1_3_3_TEMP_CORRECTION_70C;
  let best = table[0];
  for (const point of table) {
    if (Math.abs(point.ambient - ambientC) < Math.abs(best.ambient - ambientC)) best = point;
  }
  return best.factor;
}

/**
 * Разбор диапазона табл. 1.3.12 вида «3–9», «до 4», «2», «—».
 * Возвращает [min, max] либо null, если строка не применима.
 */
function parseRange(label: string): [number, number] | null {
  const s = label.trim();
  if (s === '—' || s === '') return null;
  if (s.startsWith('до ')) {
    const max = Number(s.slice(3));
    return Number.isFinite(max) ? [1, max] : null;
  }
  const dash = s.includes('–') ? '–' : s.includes('-') ? '-' : null;
  if (dash) {
    const [a, b] = s.split(dash).map((x) => Number(x.trim()));
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? [n, n] : null;
}

/**
 * Снижающий коэффициент при пучковой прокладке (ПУЭ, табл. 1.3.12,
 * многослойно и пучками, группы с k_исп ≤ 0,7).
 * count ≤ 1 (или нет данных) → 1,00. Пучок 7–9 многожильных → 0,75.
 */
export function getBundleFactor(count: number, conductor: 'single' | 'multi' = 'multi'): number {
  if (!Number.isFinite(count) || count <= 1) return 1;
  const n = Math.round(count);
  for (const row of PUE_1_3_12_BUNDLE_DERATING) {
    if (row.arrangement !== 'multilayer') continue;
    const label = conductor === 'single' ? row.singleCoreCount : row.multiCoreCount;
    const range = parseRange(label);
    if (!range) continue;
    if (n >= range[0] && n <= range[1]) {
      return row.factorLowUtilization ?? 1;
    }
  }
  // Свыше 18 в пучке — последняя ступень таблицы (консервативно)
  const last = PUE_1_3_12_BUNDLE_DERATING.filter((r) => r.arrangement === 'multilayer').pop();
  return last?.factorLowUtilization ?? 1;
}

/** Расчётный ток нагрузки I_B, А. */
export function calcLoadCurrent(input: {
  mode: 'power' | 'current';
  powerKw?: number;
  currentA?: number;
  phases: PhaseCount;
  voltageV?: number;
  cosPhi: number;
}): { ib: number; voltageV: number } {
  const voltageV = input.voltageV ?? (input.phases === 1 ? 220 : 380);
  if (input.mode === 'current') {
    return { ib: input.currentA ?? 0, voltageV };
  }
  const powerW = (input.powerKw ?? 0) * 1000;
  const cosPhi = input.cosPhi > 0 ? input.cosPhi : 1;
  const ib =
    input.phases === 1 ? powerW / (voltageV * cosPhi) : powerW / (SQRT3 * voltageV * cosPhi);
  return { ib, voltageV };
}

/** Определяет тип жил в пучке по умолчанию из колонки прокладки. */
function defaultBundleConductor(column: InstallationColumn): 'single' | 'multi' {
  return column === 'twoSingleInTube' ||
    column === 'threeSingleInTube' ||
    column === 'fourSingleInTube' ||
    column === 'singleInAir'
    ? 'single'
    : 'multi';
}

/**
 * Основной расчёт: ток нагрузки → поправки → перебор сечений по возрастанию
 * (первое, где I_Z·k_т·k_пучка ≥ I_B) → подбор автомата по правилу I_B ≤ I_n ≤ I_Z
 * (ГОСТ Р 50571.4.43-2012, п. 433.1); если I_n > I_Z — сечение поднимается на ступень.
 */
export function calcCable(input: CableInput): CableResult {
  const { ib, voltageV } = calcLoadCurrent(input);
  const tableRef = getTableRef(input.kind, input.material);
  const table = getCurrentTable(input.kind, input.material);

  const kTemp = getTempFactor(input.ambientC ?? 25, input.insulationC ?? 65);
  const bundleCount = input.bundleCount ?? 1;
  const kBundle = getBundleFactor(bundleCount, input.bundleConductor ?? defaultBundleConductor(input.column));
  const kTotal = kTemp * kBundle;

  const warnings: string[] = [];
  const steps: EngineStep[] = [];

  // --- Шаг 1: ток нагрузки ---
  if (input.mode === 'power') {
    const powerW = (input.powerKw ?? 0) * 1000;
    if (input.phases === 1) {
      steps.push({
        title: 'Ток нагрузки',
        formula: 'I = P / (U · cosφ)',
        substitution: `I = ${fmt(powerW, 0)} / (${fmt(voltageV, 0)} · ${fmt(input.cosPhi)}) = ${fmt(ib)} А`,
        norm: { label: 'ПУЭ 7 изд., гл. 1.3', anchor: 'pue-1-3-4' },
      });
    } else {
      steps.push({
        title: 'Ток нагрузки (трёхфазная сеть)',
        formula: 'I = P / (√3 · U_л · cosφ)',
        substitution: `I = ${fmt(powerW, 0)} / (${fmt(SQRT3)} · ${fmt(voltageV, 0)} · ${fmt(input.cosPhi)}) = ${fmt(ib)} А`,
        norm: { label: 'ПУЭ 7 изд., гл. 1.3', anchor: 'pue-1-3-4' },
      });
    }
  } else {
    steps.push({
      title: 'Ток нагрузки задан',
      substitution: `I_B = ${fmt(ib)} А`,
      norm: { label: 'ПУЭ 7 изд., гл. 1.3', anchor: 'pue-1-3-4' },
    });
  }

  // --- Шаг 2: поправочные коэффициенты ---
  steps.push({
    title: 'Поправочные коэффициенты',
    formula: 'k = k_т · k_пучка',
    substitution: `k_т = ${fmtK(kTemp)} (среда ${fmt(input.ambientC ?? 25, 0)} °C, табл. 1.3.3); k_пучка = ${fmtK(kBundle)} (${
      bundleCount > 1 ? `${fmt(bundleCount, 0)} в пучке, табл. 1.3.12` : 'пучка нет'
    })`,
    norm: { label: 'ПУЭ, табл. 1.3.3 / 1.3.12', anchor: 'pue-1-3-3' },
  });

  if (ib <= 0) {
    return {
      status: 'danger',
      ib,
      voltageV,
      kTemp,
      kBundle,
      kTotal,
      sectionMm2: null,
      izTable: null,
      izCorrected: null,
      breakerA: null,
      coordinationOk: null,
      sectionUncorrectedMm2: null,
      tableRef,
      warnings: ['Введите мощность или ток нагрузки больше нуля.'],
      steps,
    };
  }

  // --- Подбор автомата из ряда ---
  const fixedBreaker = typeof input.breakerA === 'number' ? input.breakerA : null;
  if (fixedBreaker !== null && fixedBreaker < ib) {
    warnings.push(
      `Выбранный автомат ${fmt(fixedBreaker, 0)} А меньше тока нагрузки ${fmt(ib)} А — он будет отключаться. Увеличьте номинал.`,
    );
  }

  /**
   * Ищет первое сечение, для которого выполняется координация:
   * существует номинал автомата In: I_B ≤ In ≤ I_Z·k.
   * Возвращает сечение, I_Z табличный/с поправками и In.
   */
  function pickSection(k: number): {
    sectionMm2: number | null;
    izTable: number | null;
    izCorrected: number | null;
    breakerA: number | null;
    skipped: { section: number; iz: number }[];
  } {
    const skipped: { section: number; iz: number }[] = [];
    for (const row of table) {
      const iz = getColumnCurrent(row, input.column);
      if (iz === null) continue;
      const izCorr = iz * k;
      if (izCorr < ib) {
        skipped.push({ section: row.section, iz });
        continue;
      }
      if (fixedBreaker !== null) {
        if (fixedBreaker >= ib && fixedBreaker <= izCorr) {
          return { sectionMm2: row.section, izTable: iz, izCorrected: izCorr, breakerA: fixedBreaker, skipped };
        }
        // Фиксированный автомат не защищает это сечение — поднимаем сечение
        skipped.push({ section: row.section, iz });
        continue;
      }
      const inAuto = BREAKER_RATINGS_A.find((r) => r >= ib);
      if (inAuto === undefined) {
        return { sectionMm2: null, izTable: null, izCorrected: null, breakerA: null, skipped };
      }
      if (inAuto <= izCorr) {
        return { sectionMm2: row.section, izTable: iz, izCorrected: izCorr, breakerA: inAuto, skipped };
      }
      // I_n > I_Z — автомат не защитит кабель, поднимаем сечение
      skipped.push({ section: row.section, iz });
    }
    return { sectionMm2: null, izTable: null, izCorrected: null, breakerA: fixedBreaker, skipped };
  }

  const corrected = pickSection(kTotal);
  const uncorrected = pickSection(1);

  // --- Шаг 3: требуемый длительный ток ---
  const requiredBreaker = fixedBreaker ?? BREAKER_RATINGS_A.find((r) => r >= ib) ?? null;
  if (requiredBreaker !== null) {
    steps.push({
      title: 'Требуемый длительный ток кабеля',
      formula: "I'_Z = I_n / (k_т · k_пучка)",
      substitution: `I'_Z = ${fmt(requiredBreaker, 0)} / (${fmtK(kTemp)} · ${fmtK(kBundle)}) = ${fmt(requiredBreaker / kTotal)} А`,
      norm: { label: 'ПУЭ 3.1.4', anchor: 'pue-3-1-4' },
    });
  }

  // --- Шаг 4: выбор сечения по таблице ---
  if (corrected.sectionMm2 !== null) {
    // Показываем ВСЕ отклонённые сечения, а не только последнее — пользователь
    // видит, почему меньшие сечения не прошли
    const explain = corrected.skipped
      .map(
        (s) =>
          `${fmtSection(s.section)} держит ${fmt(s.iz * kTotal)} А < ${fmt(requiredBreaker ?? ib)} А — мало; `,
      )
      .join('');
    steps.push({
      title: 'Выбор сечения по таблице',
      formula: `I_Z · k_т · k_пучка ≥ I_n (${tableRef.label})`,
      substitution: `${explain}${fmtSection(corrected.sectionMm2)}: ${fmt(corrected.izTable ?? 0)} · ${fmtK(kTemp)} · ${fmtK(kBundle)} = ${fmt(corrected.izCorrected ?? 0)} А ≥ ${fmt(requiredBreaker ?? ib)} А — подходит`,
      norm: { label: tableRef.label, anchor: tableRef.anchor },
    });
  } else {
    warnings.push(
      'Ни одно сечение из таблицы ПУЭ не покрывает нагрузку с учётом поправок — нужна линия большего сечения вне диапазона таблицы или разбиение нагрузки.',
    );
  }

  // --- Шаг 5: проверка защиты ---
  const coordinationOk =
    corrected.sectionMm2 !== null && corrected.breakerA !== null
      ? ib <= corrected.breakerA && corrected.breakerA <= (corrected.izCorrected ?? 0)
      : null;
  if (coordinationOk !== null) {
    steps.push({
      title: 'Проверка защиты кабеля автоматом',
      formula: 'I_B ≤ I_n ≤ I_Z',
      substitution: `${fmt(ib)} ≤ ${fmt(corrected.breakerA ?? 0, 0)} ≤ ${fmt(corrected.izCorrected ?? 0)} А ${
        coordinationOk ? '✓ — автомат защищает кабель' : '✗ — автомат НЕ защищает кабель'
      }`,
      norm: { label: 'ГОСТ Р 50571.4.43, п. 433.1', anchor: 'gost-50571-433-1' },
    });
  }

  // --- Статус и предупреждения ---
  let status: EngineStatus = 'ok';
  if (corrected.sectionMm2 === null || coordinationOk === false) {
    status = 'danger';
  } else if (
    kTotal < 1 &&
    corrected.sectionMm2 !== null &&
    uncorrected.sectionMm2 !== null &&
    corrected.sectionMm2 > uncorrected.sectionMm2
  ) {
    status = 'warning';
    warnings.push(
      `Поправки (k = ${fmtK(kTotal)}) снизили допустимый ток: сечение увеличено с ${fmtSection(uncorrected.sectionMm2)} до ${fmtSection(corrected.sectionMm2)}.`,
    );
  }

  return {
    status,
    ib,
    voltageV,
    kTemp,
    kBundle,
    kTotal,
    sectionMm2: corrected.sectionMm2,
    izTable: corrected.izTable,
    izCorrected: corrected.izCorrected,
    breakerA: corrected.breakerA,
    coordinationOk,
    sectionUncorrectedMm2: uncorrected.sectionMm2,
    tableRef,
    warnings,
    steps,
  };
}
