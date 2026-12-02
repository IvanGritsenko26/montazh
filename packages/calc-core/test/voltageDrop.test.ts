/**
 * Эталонные тесты ядра падения напряжения (источник чисел: info.md §9, §10, §13).
 */
import { describe, expect, it } from 'vitest';
import {
  calcDropVolts,
  calcVoltageDrop,
  getBaseLimit,
  getLongLineBonus,
  getResistance,
} from '../src/voltageDrop';

describe('getResistance (ГОСТ 22483-2012)', () => {
  it('Cu 2,5 мм² → 7,41 Ом/км; Cu 4 мм² → 4,61 Ом/км', () => {
    expect(getResistance('cu', 2.5)).toBe(7.41);
    expect(getResistance('cu', 4)).toBe(4.61);
  });

  it('Al 2,5 мм² → 12,1 Ом/км', () => {
    expect(getResistance('al', 2.5)).toBe(12.1);
  });
});

describe('calcVoltageDrop — эталон (d)', () => {
  // 3,5 кВт, 220 В, cosφ=1 → I = 15,91 А; L = 30 м, Cu 2,5 мм² (R0 = 7,41):
  // ΔU = 2·15,91·30·7,41/1000 = 7,07 В = 3,21 % — для освещения (3 %) превышение;
  // предлагается 4 мм² (R0 = 4,61): ΔU ≈ 2,01 %.
  const r = calcVoltageDrop({
    phases: 1,
    voltageV: 220,
    mode: 'power',
    powerKw: 3.5,
    cosPhi: 1,
    lengthM: 30,
    sectionMm2: 2.5,
    material: 'cu',
    loadType: 'lighting',
  });

  it('ток 15,91 А; ΔU = 7,07 В = 3,21 %', () => {
    expect(r.currentA).toBeCloseTo(15.91, 2);
    expect(r.r0).toBe(7.41);
    expect(r.deltaUv).toBeCloseTo(7.07, 2);
    expect(r.deltaUpc).toBeCloseTo(3.21, 1);
  });

  it('норма освещения 3 % превышена → danger', () => {
    expect(r.limitBasePc).toBe(3);
    expect(r.limitPc).toBe(3);
    expect(r.withinLimit).toBe(false);
    expect(r.status).toBe('danger');
  });

  it('предлагается 4 мм² с ΔU ≈ 2,0 %', () => {
    const s4 = r.suggestions.find((s) => s.sectionMm2 === 4);
    expect(s4).toBeDefined();
    expect(s4!.deltaUpc).toBeCloseTo(2.0, 1);
    expect(s4!.ok).toBe(true);
  });
});

describe('формулы и нормы', () => {
  it('1ф: ΔU_В = 2·I·L·R0·cosφ/1000 (контроль по эталону d)', () => {
    expect(calcDropVolts(1, 15.91, 30, 7.41, 1)).toBeCloseTo(7.07, 2);
  });

  it('3ф: ΔU_В = √3·I·L·R0·cosφ/1000', () => {
    // √3·10·50·1,83·0,9/1000 = 1,426 В
    expect(calcDropVolts(3, 10, 50, 1.83, 0.9)).toBeCloseTo(1.426, 2);
  });

  it('нормы табл. G.52.1: тип A 3/5 %, тип B 6/8 %', () => {
    expect(getBaseLimit('lighting', 'A')).toBe(3);
    expect(getBaseLimit('other', 'A')).toBe(5);
    expect(getBaseLimit('lighting', 'B')).toBe(6);
    expect(getBaseLimit('other', 'B')).toBe(8);
  });

  it('добавка за длину: ≤100 м — 0; 150 м — +0,25 %; ≥200 м — не более +0,5 %', () => {
    expect(getLongLineBonus(100)).toBe(0);
    expect(getLongLineBonus(150)).toBeCloseTo(0.25, 5);
    expect(getLongLineBonus(300)).toBe(0.5);
  });

  it('линия 150 м: норма 5 % + 0,25 % = 5,25 %', () => {
    const r = calcVoltageDrop({
      phases: 1,
      voltageV: 220,
      mode: 'current',
      currentA: 10,
      cosPhi: 1,
      lengthM: 150,
      sectionMm2: 2.5,
      material: 'cu',
      loadType: 'other',
    });
    expect(r.limitBasePc).toBe(5);
    expect(r.longLineBonusPc).toBeCloseTo(0.25, 5);
    expect(r.limitPc).toBeCloseTo(5.25, 5);
  });

  it('норма выполняется → status ok, предложений нет', () => {
    const r = calcVoltageDrop({
      phases: 1,
      voltageV: 220,
      mode: 'current',
      currentA: 5,
      cosPhi: 1,
      lengthM: 10,
      sectionMm2: 2.5,
      material: 'cu',
      loadType: 'other',
    });
    expect(r.withinLimit).toBe(true);
    expect(r.status).toBe('ok');
    expect(r.suggestions).toHaveLength(0);
  });

  it('алюминий 4 мм² (R0=7,41) повторяет эталон меди 2,5 мм² по ΔU', () => {
    const al = calcVoltageDrop({
      phases: 1,
      voltageV: 220,
      mode: 'current',
      currentA: 15.91,
      cosPhi: 1,
      lengthM: 30,
      sectionMm2: 4,
      material: 'al',
      loadType: 'lighting',
    });
    expect(al.r0).toBe(7.41);
    expect(al.deltaUv).toBeCloseTo(7.07, 2);
  });
});
