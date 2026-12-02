/**
 * Эталонные тесты ядра выбора сечения (источник чисел: info.md).
 */
import { describe, expect, it } from 'vitest';
import {
  calcCable,
  calcLoadCurrent,
  getBundleFactor,
  getTempFactor,
} from '../src/cable';

describe('calcLoadCurrent', () => {
  // Эталон (a): 5 кВт, 220 В, cosφ = 0,95 → I_B = 23,92 А
  it('5 кВт, 220 В, cosφ=0,95 → I_B = 23,92 А (±0,01)', () => {
    const { ib } = calcLoadCurrent({ mode: 'power', powerKw: 5, phases: 1, voltageV: 220, cosPhi: 0.95 });
    expect(ib).toBeCloseTo(23.92, 2);
  });

  // Эталон (c): 10 кВт, 380 В, cosφ = 0,85 → I = 17,87 А
  it('3ф: 10 кВт, 380 В, cosφ=0,85 → I = 17,87 А (±0,01)', () => {
    const { ib } = calcLoadCurrent({ mode: 'power', powerKw: 10, phases: 3, voltageV: 380, cosPhi: 0.85 });
    expect(ib).toBeCloseTo(17.87, 2);
  });

  it('режим «знаю ток» — I_B берётся как задано', () => {
    const { ib } = calcLoadCurrent({ mode: 'current', currentA: 14, phases: 1, cosPhi: 1 });
    expect(ib).toBe(14);
  });
});

describe('calcCable — эталон (a)', () => {
  // 5 кВт, 220 В, cosφ=0,95, медь, один трёхжильный в трубе (табл. 1.3.4):
  // 2,5 мм² → 21 А не проходит, 4 мм² → 27 А проходит; автомат 25 А (23,92 ≤ 25 ≤ 27).
  const result = calcCable({
    mode: 'power',
    powerKw: 5,
    phases: 1,
    voltageV: 220,
    cosPhi: 0.95,
    material: 'cu',
    kind: 'wire',
    column: 'oneThreeCoreInTube',
    ambientC: 25,
    bundleCount: 1,
    breakerA: 'auto',
  });

  it('I_B = 23,92 А', () => {
    expect(result.ib).toBeCloseTo(23.92, 2);
  });

  it('сечение 4 мм² (2,5 мм² не проходит: 21 А < 23,92 А)', () => {
    expect(result.sectionMm2).toBe(4);
    expect(result.izTable).toBe(27);
    expect(result.izCorrected).toBeCloseTo(27, 5);
  });

  it('автомат 25 А: 23,92 ≤ 25 ≤ 27, координация выполняется', () => {
    expect(result.breakerA).toBe(25);
    expect(result.coordinationOk).toBe(true);
    expect(result.status).toBe('ok');
  });

  it('решение содержит шаги с формулами и ссылками на нормы', () => {
    expect(result.steps.length).toBeGreaterThanOrEqual(5);
    expect(result.steps[0].formula).toContain('I = P / (U · cosφ)');
    expect(result.steps[0].substitution).toContain('23,92');
    const norms = result.steps.map((s) => s.norm?.label ?? '').join(' ');
    expect(norms).toContain('1.3.4');
    expect(norms).toContain('433.1');
  });
});

describe('getBundleFactor — эталон (b)', () => {
  it('пучок 7–9 многожильных → k = 0,75 (табл. 1.3.12)', () => {
    expect(getBundleFactor(7, 'multi')).toBe(0.75);
    expect(getBundleFactor(8, 'multi')).toBe(0.75);
    expect(getBundleFactor(9, 'multi')).toBe(0.75);
  });

  it('остальные ступени таблицы 1.3.12', () => {
    expect(getBundleFactor(1, 'multi')).toBe(1);
    expect(getBundleFactor(4, 'multi')).toBe(1);
    expect(getBundleFactor(5, 'multi')).toBe(0.85);
    expect(getBundleFactor(6, 'multi')).toBe(0.85);
    expect(getBundleFactor(10, 'multi')).toBe(0.7);
    expect(getBundleFactor(12, 'multi')).toBe(0.65);
    expect(getBundleFactor(18, 'multi')).toBe(0.6);
  });

  it('одножильные: 3–9 → 0,75; 2 → 0,85', () => {
    expect(getBundleFactor(2, 'single')).toBe(0.85);
    expect(getBundleFactor(5, 'single')).toBe(0.75);
  });
});

describe('getTempFactor (табл. 1.3.3)', () => {
  it('жилы 65 °C: +25 → 1,00; +40 → 0,79; −5 → 1,32', () => {
    expect(getTempFactor(25, 65)).toBe(1);
    expect(getTempFactor(40, 65)).toBe(0.79);
    expect(getTempFactor(-5, 65)).toBe(1.32);
  });

  it('жилы 70 °C: +35 → 0,88', () => {
    expect(getTempFactor(35, 70)).toBe(0.88);
  });
});

describe('calcCable — поправки и координация', () => {
  it('пучок снижает I_Z → сечение растёт (warning)', () => {
    // Тот же эталон (a), но 8 кабелей в пучке: k = 0,75.
    // 4 мм²: 27·0,75 = 20,25 < 25; 6 мм²: 34·0,75 = 25,5 ≥ 25 → 6 мм².
    const r = calcCable({
      mode: 'power',
      powerKw: 5,
      phases: 1,
      voltageV: 220,
      cosPhi: 0.95,
      material: 'cu',
      kind: 'wire',
      column: 'oneThreeCoreInTube',
      ambientC: 25,
      bundleCount: 8,
      breakerA: 'auto',
    });
    expect(r.kBundle).toBe(0.75);
    expect(r.sectionMm2).toBe(6);
    expect(r.breakerA).toBe(25);
    expect(r.coordinationOk).toBe(true);
    expect(r.status).toBe('warning');
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it('жара +40 °C (k=0,79): 6 мм²: 34·0,79 = 26,86 ≥ 25 → 6 мм²', () => {
    const r = calcCable({
      mode: 'power',
      powerKw: 5,
      phases: 1,
      voltageV: 220,
      cosPhi: 0.95,
      material: 'cu',
      kind: 'wire',
      column: 'oneThreeCoreInTube',
      ambientC: 40,
      breakerA: 'auto',
    });
    expect(r.kTemp).toBe(0.79);
    expect(r.sectionMm2).toBe(6);
    expect(r.coordinationOk).toBe(true);
  });

  it('фиксированный автомат меньше I_B — предупреждение', () => {
    const r = calcCable({
      mode: 'current',
      currentA: 20,
      phases: 1,
      cosPhi: 1,
      material: 'cu',
      kind: 'wire',
      column: 'oneThreeCoreInTube',
      breakerA: 16,
    });
    expect(r.warnings.some((w) => w.includes('меньше тока нагрузки'))).toBe(true);
  });

  it('кабель в земле (табл. 1.3.6): 30 А, Cu трёхжильный в земле → 2,5 мм² (38 А), автомат 32 А', () => {
    const r = calcCable({
      mode: 'current',
      currentA: 30,
      phases: 1,
      cosPhi: 1,
      material: 'cu',
      kind: 'cable',
      column: 'threeCoreInGround',
      breakerA: 'auto',
    });
    expect(r.sectionMm2).toBe(2.5);
    expect(r.breakerA).toBe(32);
    expect(r.coordinationOk).toBe(true);
    expect(r.tableRef.label).toContain('1.3.6');
  });

  it('алюминий (табл. 1.3.5): 30 А открыто → 4 мм² (32 А), автомат 32 А', () => {
    const r = calcCable({
      mode: 'current',
      currentA: 30,
      phases: 1,
      cosPhi: 1,
      material: 'al',
      kind: 'wire',
      column: 'open',
      breakerA: 'auto',
    });
    expect(r.sectionMm2).toBe(4);
    expect(r.breakerA).toBe(32);
    expect(r.coordinationOk).toBe(true);
  });

  it('нагрузка выше таблицы → danger, сечение null', () => {
    const r = calcCable({
      mode: 'current',
      currentA: 5000,
      phases: 1,
      cosPhi: 1,
      material: 'cu',
      kind: 'wire',
      column: 'open',
      breakerA: 'auto',
    });
    expect(r.sectionMm2).toBeNull();
    expect(r.status).toBe('danger');
  });
});
