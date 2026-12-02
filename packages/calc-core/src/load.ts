/**
 * Нагрузка линии: список потребителей → Σ кВт → расчётный ток → сечение и автомат.
 * Тонкий модуль поверх calcLoadCurrent/calcCable (формулы не дублируются).
 */
import { calcCable, calcLoadCurrent, type CableInput, type CableResult, type PhaseCount } from './cable';

export interface LoadItem {
  /** Название потребителя */
  title: string;
  /** Мощность одного прибора, кВт (с шильдика) */
  powerKw: number;
  /** Количество */
  qty: number;
}

export interface LoadInput {
  items: LoadItem[];
  /** Коэффициент одновременности 0…1 */
  demandFactor: number;
  phases: PhaseCount;
  voltageV?: number;
  cosPhi: number;
  /** Условия прокладки для подбора сечения (без нагрузки — она считается здесь) */
  line: Pick<CableInput, 'material' | 'kind' | 'column' | 'ambientC' | 'bundleCount'>;
}

export interface LoadResult {
  /** Установленная мощность Σ P·n, кВт */
  installedKw: number;
  /** Расчётная мощность с коэффициентом одновременности, кВт */
  designKw: number;
  /** Расчётный ток, А */
  ib: number;
  /** Подбор кабеля и автомата (calcCable) */
  cable: CableResult;
}

export function calcLoad(input: LoadInput): LoadResult {
  const installedKw = input.items.reduce(
    (sum, it) => sum + Math.max(0, it.powerKw) * Math.max(0, Math.floor(it.qty)),
    0,
  );
  const k = Math.min(1, Math.max(0, input.demandFactor));
  const designKw = installedKw * k;
  const { ib } = calcLoadCurrent({
    mode: 'power',
    powerKw: designKw,
    phases: input.phases,
    voltageV: input.voltageV,
    cosPhi: input.cosPhi,
  });
  const cable = calcCable({
    mode: 'power',
    powerKw: designKw,
    phases: input.phases,
    voltageV: input.voltageV,
    cosPhi: input.cosPhi,
    breakerA: 'auto',
    ...input.line,
  });
  return { installedKw, designKw, ib, cable };
}
