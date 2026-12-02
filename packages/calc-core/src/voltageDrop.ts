/**
 * Расчётное ядро: падение напряжения в линии.
 *
 * Нормативная база (все числа — из src/data/norms, источник info.md):
 * - ГОСТ Р 50571.5.52-2011, прил. G, табл. G.52.1 — нормы ΔU:
 *   тип A (общая сеть НН): 3 % освещение / 5 % прочие; тип B: 6 % / 8 %;
 *   при L > 100 м — +0,005 % за каждый метр свыше 100 м (не более +0,5 %);
 * - ГОСТ 22483-2012 (МЭК 60228) — погонные сопротивления жил R0, Ом/км при 20 °C;
 * - ГОСТ 32144-2013 — отклонение напряжения ±5 % норма / ±10 % предел.
 *
 * Формулы (info.md §9, §13), R0 в Ом/км, L в метрах:
 * 1ф: ΔU_В = 2·I·L·R0·cosφ/1000;  3ф: ΔU_В = √3·I·L·R0·cosφ/1000;
 * ΔU% = ΔU_В/U_ном·100.
 */

import {
  GOST_22483_ALUMINIUM_RESISTANCE,
  GOST_22483_COPPER_RESISTANCE,
  GOST_50571_5_52_VOLTAGE_DROP_LIMITS,
  LONG_LINE_ALLOWANCE,
  type ResistancePoint,
} from '@montazh/norms-data';
import { SQRT3, fmt, fmtSection, type EngineStatus, type EngineStep } from './common';
import type { ConductorMaterial, PhaseCount } from './cable';

export type DropLoadType = 'lighting' | 'other';
export type DropNetworkType = 'A' | 'B';

export interface VoltageDropInput {
  /** Число фаз */
  phases: PhaseCount;
  /** Напряжение сети, В (по умолчанию 220 для 1ф, 380 для 3ф) */
  voltageV?: number;
  /** Режим ввода нагрузки */
  mode?: 'current' | 'power';
  /** Ток нагрузки, А */
  currentA?: number;
  /** Мощность, кВт (при mode = 'power') */
  powerKw?: number;
  /** cos φ (участвует и в пересчёте мощности, и в формуле ΔU) */
  cosPhi: number;
  /** Длина линии в одну сторону, м */
  lengthM: number;
  /** Сечение жилы, мм² */
  sectionMm2: number;
  /** Материал жилы */
  material: ConductorMaterial;
  /** Тип нагрузки: освещение (3 %) / прочие (5 %) для типа A */
  loadType: DropLoadType;
  /** Тип питания по табл. G.52.1: A — общая сеть НН, B — собственный источник */
  networkType?: DropNetworkType;
}

export interface DropSuggestion {
  /** Сечение ступени, мм² */
  sectionMm2: number;
  /** R0 ступени, Ом/км */
  r0: number;
  /** ΔU на ступени, В */
  deltaUv: number;
  /** ΔU на ступени, % */
  deltaUpc: number;
  /** Норма выполняется */
  ok: boolean;
}

export interface VoltageDropResult {
  status: EngineStatus;
  /** Ток нагрузки, А */
  currentA: number;
  /** Напряжение сети, В */
  voltageV: number;
  /** Погонное сопротивление жилы R0, Ом/км (null — сечение вне таблицы ГОСТ 22483) */
  r0: number | null;
  /** Падение напряжения, В */
  deltaUv: number;
  /** Падение напряжения, % */
  deltaUpc: number;
  /** Действующая норма с учётом добавки за длину, % */
  limitPc: number;
  /** Базовая норма по табл. G.52.1, % */
  limitBasePc: number;
  /** Добавка за длину свыше 100 м, % (0 при L ≤ 100 м) */
  longLineBonusPc: number;
  /** Норма выполняется */
  withinLimit: boolean;
  /** Ступени сечения выше текущего с их ΔU (до первой проходящей включительно) */
  suggestions: DropSuggestion[];
  /** Пошаговое решение */
  steps: EngineStep[];
}

/** Таблица сопротивлений по материалу (ГОСТ 22483-2012). */
export function getResistanceTable(material: ConductorMaterial): ResistancePoint[] {
  return material === 'cu' ? GOST_22483_COPPER_RESISTANCE : GOST_22483_ALUMINIUM_RESISTANCE;
}

/** R0 сечения, Ом/км (null — сечения нет в таблице). */
export function getResistance(material: ConductorMaterial, sectionMm2: number): number | null {
  const point = getResistanceTable(material).find((p) => p.section === sectionMm2);
  return point ? point.ohmPerKm : null;
}

/** Базовая норма ΔU по табл. G.52.1, %. */
export function getBaseLimit(loadType: DropLoadType, networkType: DropNetworkType = 'A'): number {
  const limits =
    networkType === 'A' ? GOST_50571_5_52_VOLTAGE_DROP_LIMITS.typeA : GOST_50571_5_52_VOLTAGE_DROP_LIMITS.typeB;
  return loadType === 'lighting' ? limits.lighting : limits.other;
}

/**
 * Добавка к норме при длине линии свыше 100 м:
 * +0,005 % за каждый метр свыше 100 м, не более +0,5 % (табл. G.52.1).
 */
export function getLongLineBonus(lengthM: number): number {
  if (lengthM <= LONG_LINE_ALLOWANCE.thresholdM) return 0;
  return Math.min(
    LONG_LINE_ALLOWANCE.perMeterPercent * (lengthM - LONG_LINE_ALLOWANCE.thresholdM),
    LONG_LINE_ALLOWANCE.maxPercent,
  );
}

/** Падение напряжения, В. R0 в Ом/км, L в метрах. */
export function calcDropVolts(
  phases: PhaseCount,
  currentA: number,
  lengthM: number,
  r0: number,
  cosPhi: number,
): number {
  const factor = phases === 1 ? 2 : SQRT3;
  return (factor * currentA * lengthM * r0 * cosPhi) / 1000;
}

/** Основной расчёт падения напряжения с предложением ступеней сечения. */
export function calcVoltageDrop(input: VoltageDropInput): VoltageDropResult {
  const voltageV = input.voltageV ?? (input.phases === 1 ? 220 : 380);
  const cosPhi = input.cosPhi > 0 ? input.cosPhi : 1;
  const currentA =
    input.mode === 'power'
      ? input.phases === 1
        ? ((input.powerKw ?? 0) * 1000) / (voltageV * cosPhi)
        : ((input.powerKw ?? 0) * 1000) / (SQRT3 * voltageV * cosPhi)
      : (input.currentA ?? 0);

  const limitBasePc = getBaseLimit(input.loadType, input.networkType ?? 'A');
  const longLineBonusPc = getLongLineBonus(input.lengthM);
  const limitPc = limitBasePc + longLineBonusPc;

  const steps: EngineStep[] = [];
  const r0 = getResistance(input.material, input.sectionMm2);

  // --- Шаг 1: погонное сопротивление жилы ---
  steps.push({
    title: 'Погонное сопротивление жилы',
    substitution:
      r0 !== null
        ? `R0 = ${fmt(r0)} Ом/км для ${fmtSection(input.sectionMm2)} ${input.material === 'cu' ? 'Cu' : 'Al'} при 20 °C`
        : `Сечение ${fmtSection(input.sectionMm2)} отсутствует в таблице ГОСТ 22483-2012`,
    norm: { label: 'ГОСТ 22483-2012', anchor: 'gost-22483' },
  });

  if (r0 === null || currentA <= 0 || input.lengthM <= 0) {
    return {
      status: 'danger',
      currentA,
      voltageV,
      r0,
      deltaUv: 0,
      deltaUpc: 0,
      limitPc,
      limitBasePc,
      longLineBonusPc,
      withinLimit: false,
      suggestions: [],
      steps,
    };
  }

  // --- Шаг 2: падение напряжения ---
  const deltaUv = calcDropVolts(input.phases, currentA, input.lengthM, r0, cosPhi);
  const formula =
    input.phases === 1 ? 'ΔU = 2·I·L·R0·cosφ / 1000' : 'ΔU = √3·I·L·R0·cosφ / 1000';
  const factorText = input.phases === 1 ? '2' : fmt(SQRT3);
  steps.push({
    title: `Падение напряжения (${input.phases === 1 ? 'однофазная линия' : 'трёхфазная линия'})`,
    formula,
    substitution: `ΔU = ${factorText}·${fmt(currentA)}·${fmt(input.lengthM, 0)}·${fmt(r0)}·${fmt(cosPhi)} / 1000 = ${fmt(deltaUv, 3)} В`,
  });

  // --- Шаг 3: в процентах ---
  const deltaUpc = (deltaUv / voltageV) * 100;
  steps.push({
    title: 'В процентах от номинала',
    formula: 'ΔU% = ΔU / U_ном · 100',
    substitution: `ΔU% = ${fmt(deltaUv, 3)} / ${fmt(voltageV, 0)} · 100 = ${fmt(deltaUpc, 3)} %`,
  });

  // --- Шаг 4: сверка с нормой ---
  const withinLimit = deltaUpc <= limitPc;
  const loadLabel = input.loadType === 'lighting' ? 'освещение' : 'силовая нагрузка';
  steps.push({
    title: 'Сверка с нормой',
    formula:
      longLineBonusPc > 0
        ? `норма = ${fmt(limitBasePc, 0)} % + ${fmt(longLineBonusPc)} % (длина > 100 м) = ${fmt(limitPc)} %`
        : `норма для «${loadLabel}» = ${fmt(limitBasePc, 0)} %`,
    substitution: `${fmt(deltaUpc)} % ${withinLimit ? '≤' : '>'} ${fmt(limitPc)} % — ${
      withinLimit ? 'норма выполняется ✓' : 'норма НЕ выполняется'
    }`,
    norm: { label: 'ГОСТ Р 50571.5.52, табл. G.52.1', anchor: 'gost-50571-g' },
  });

  // --- Шаг 5: ступени сечения выше ---
  const suggestions: DropSuggestion[] = [];
  if (!withinLimit) {
    const table = getResistanceTable(input.material);
    const bigger = table.filter((p) => p.section > input.sectionMm2);
    for (const point of bigger) {
      const du = calcDropVolts(input.phases, currentA, input.lengthM, point.ohmPerKm, cosPhi);
      const dpc = (du / voltageV) * 100;
      const ok = dpc <= limitPc;
      suggestions.push({ sectionMm2: point.section, r0: point.ohmPerKm, deltaUv: du, deltaUpc: dpc, ok });
      if (ok) break; // до первой проходящей ступени включительно
    }
    const firstOk = suggestions.find((s) => s.ok);
    if (firstOk) {
      steps.push({
        title: 'Ступень сечения выше',
        formula: `R0(${fmtSection(firstOk.sectionMm2)}) = ${fmt(firstOk.r0)} Ом/км`,
        substitution: `ΔU = ${fmt(firstOk.deltaUv, 3)} В = ${fmt(firstOk.deltaUpc, 3)} % ≤ ${fmt(limitPc)} % ✓`,
        norm: { label: 'ГОСТ 22483-2012', anchor: 'gost-22483' },
      });
    }
  }

  return {
    status: withinLimit ? 'ok' : 'danger',
    currentA,
    voltageV,
    r0,
    deltaUv,
    deltaUpc,
    limitPc,
    limitBasePc,
    longLineBonusPc,
    withinLimit,
    suggestions,
    steps,
  };
}
