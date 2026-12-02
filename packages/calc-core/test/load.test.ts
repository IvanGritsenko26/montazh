/**
 * Контрольные точки модуля «Нагрузка линии». Ожидаемые значения посчитаны
 * вручную по I = P / (U·cosφ) (1ф) и I = P / (√3·U·cosφ) (3ф) и по табл. 1.3.4 ПУЭ
 * (медь, один трёхжильный в трубе — см. pue134.ts).
 */
import { describe, expect, it } from 'vitest';
import { calcLoad } from '../src/load';
import { calcCable } from '../src/cable';

const tube = { material: 'cu' as const, kind: 'wire' as const, column: 'oneThreeCoreInTube' as const, ambientC: 25, bundleCount: 1 };

describe('calcLoad', () => {
  it('1: чайник 2 кВт + микроволновка 1 кВт, k=1 → 3 кВт, I = 3000/(220·0,95) = 14,35 А', () => {
    const r = calcLoad({
      items: [{ title: 'Чайник', powerKw: 2, qty: 1 }, { title: 'СВЧ', powerKw: 1, qty: 1 }],
      demandFactor: 1, phases: 1, voltageV: 220, cosPhi: 0.95, line: tube,
    });
    expect(r.installedKw).toBe(3);
    expect(r.designKw).toBe(3);
    expect(r.ib).toBeCloseTo(14.354, 2);
  });

  it('2: эталон cable.test — 5 кВт → сечение 4 мм², I_Z 27 А, автомат 25 А', () => {
    const r = calcLoad({
      items: [{ title: 'Варочная', powerKw: 5, qty: 1 }],
      demandFactor: 1, phases: 1, voltageV: 220, cosPhi: 0.95, line: tube,
    });
    expect(r.ib).toBeCloseTo(23.92, 2);
    expect(r.cable.sectionMm2).toBe(4);
    expect(r.cable.izTable).toBe(27);
    expect(r.cable.breakerA).toBe(25);
  });

  it('3: количество и коэффициент одновременности: 4 × 1,5 кВт, k=0,5 → 3 кВт', () => {
    const r = calcLoad({
      items: [{ title: 'Обогреватель', powerKw: 1.5, qty: 4 }],
      demandFactor: 0.5, phases: 1, voltageV: 220, cosPhi: 1, line: tube,
    });
    expect(r.installedKw).toBe(6);
    expect(r.designKw).toBe(3);
    expect(r.ib).toBeCloseTo(13.636, 2);
  });

  it('4: 3ф 10 кВт, 380 В, cosφ 0,85 → I = 17,87 А (эталон c)', () => {
    const r = calcLoad({
      items: [{ title: 'Плита 3ф', powerKw: 10, qty: 1 }],
      demandFactor: 1, phases: 3, voltageV: 380, cosPhi: 0.85, line: tube,
    });
    expect(r.ib).toBeCloseTo(17.87, 2);
  });

  it('5: результат совпадает с прямым вызовом calcCable (модуль ничего не пересчитывает сам)', () => {
    const r = calcLoad({
      items: [{ title: 'А', powerKw: 1.2, qty: 2 }, { title: 'Б', powerKw: 0.8, qty: 1 }],
      demandFactor: 0.8, phases: 1, voltageV: 230, cosPhi: 0.9, line: tube,
    });
    const direct = calcCable({ mode: 'power', powerKw: 2.56, phases: 1, voltageV: 230, cosPhi: 0.9, breakerA: 'auto', ...tube });
    expect(r.designKw).toBeCloseTo(2.56, 6);
    expect(r.cable.sectionMm2).toBe(direct.sectionMm2);
    expect(r.cable.breakerA).toBe(direct.breakerA);
  });

  it('6: отрицательные и дробные количества не ломают расчёт', () => {
    const r = calcLoad({
      items: [{ title: 'А', powerKw: -1, qty: 2 }, { title: 'Б', powerKw: 1, qty: 2.7 }],
      demandFactor: 2, phases: 1, voltageV: 220, cosPhi: 1, line: tube,
    });
    expect(r.installedKw).toBe(2);
    expect(r.designKw).toBe(2);
  });
});
