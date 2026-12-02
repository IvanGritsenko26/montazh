import { BREAKER_RATINGS_A } from '@montazh/norms-data/protection';

export type Phase = 'L1' | 'L2' | 'L3';
export type PhaseChoice = Phase | 'auto';

export interface PanelLoad {
  id: string;
  name: string;
  powerKw: number;
  cosPhi: number;
  demandFactor: number;
  phase: PhaseChoice;
  socket: boolean;
}

export interface PanelLoadResult extends PanelLoad {
  phase: Phase;
  designPowerKw: number;
  currentA: number;
  breakerA: number | null;
  rcdMa: 30 | null;
}

export interface PanelResult {
  loads: PanelLoadResult[];
  phaseCurrents: Record<Phase, number>;
  maxPhaseCurrentA: number;
  imbalancePercent: number;
  mainBreakerA: number | null;
  installedPowerKw: number;
  designPowerKw: number;
  warnings: string[];
}

export function groupCurrentA(powerKw: number, cosPhi: number, demandFactor = 1): number {
  if (powerKw < 0 || cosPhi <= 0 || cosPhi > 1 || demandFactor < 0 || demandFactor > 1) return Number.NaN;
  return (powerKw * demandFactor * 1000) / (230 * cosPhi);
}

export function nextBreaker(currentA: number): number | null {
  return BREAKER_RATINGS_A.find((rating) => rating >= currentA) ?? null;
}

/** Жадное распределение однофазных групп: самая тяжёлая — на наименее загруженную фазу. */
export function calculatePanel(input: PanelLoad[]): PanelResult {
  const auto = input.filter((load) => load.phase === 'auto').sort((a, b) => groupCurrentA(b.powerKw, b.cosPhi, b.demandFactor) - groupCurrentA(a.powerKw, a.cosPhi, a.demandFactor));
  const assigned = new Map<string, Phase>();
  const phaseCurrents: Record<Phase, number> = { L1: 0, L2: 0, L3: 0 };
  input.filter((load) => load.phase !== 'auto').forEach((load) => {
    const phase = load.phase as Phase;
    assigned.set(load.id, phase);
    phaseCurrents[phase] += groupCurrentA(load.powerKw, load.cosPhi, load.demandFactor);
  });
  auto.forEach((load) => {
    const phase = (Object.keys(phaseCurrents) as Phase[]).reduce((lightest, candidate) => phaseCurrents[candidate] < phaseCurrents[lightest] ? candidate : lightest, 'L1');
    assigned.set(load.id, phase);
    phaseCurrents[phase] += groupCurrentA(load.powerKw, load.cosPhi, load.demandFactor);
  });
  const loads = input.map((load) => {
    const currentA = groupCurrentA(load.powerKw, load.cosPhi, load.demandFactor);
    return {
      ...load, phase: assigned.get(load.id) ?? 'L1', designPowerKw: load.powerKw * load.demandFactor,
      currentA, breakerA: nextBreaker(currentA), rcdMa: load.socket ? 30 as const : null,
    };
  });
  const currents = Object.values(phaseCurrents);
  const maxPhaseCurrentA = Math.max(...currents, 0);
  const minPhaseCurrentA = Math.min(...currents);
  const warnings: string[] = [];
  if (loads.some((load) => load.breakerA === null)) warnings.push('Для части групп ток выше 63 А: нужен нестандартный для этой таблицы аппарат и отдельная проверка.');
  if (maxPhaseCurrentA > 0 && (maxPhaseCurrentA - minPhaseCurrentA) / maxPhaseCurrentA > 0.3) warnings.push('Разница загрузки фаз больше 30% от максимальной. Проверьте распределение вручную; это инженерный индикатор, а не нормативный допуск.');
  return {
    loads, phaseCurrents, maxPhaseCurrentA,
    imbalancePercent: maxPhaseCurrentA > 0 ? ((maxPhaseCurrentA - minPhaseCurrentA) / maxPhaseCurrentA) * 100 : 0,
    mainBreakerA: input.length ? nextBreaker(maxPhaseCurrentA) : null,
    installedPowerKw: input.reduce((sum, load) => sum + load.powerKw, 0),
    designPowerKw: input.reduce((sum, load) => sum + load.powerKw * load.demandFactor, 0),
    warnings,
  };
}
