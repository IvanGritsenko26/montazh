/**
 * Эталоны проверки сечения по диаметру (ТЗ ветки calc-pro):
 *  c) заявлено 2,5 мм², замер 1,62 мм → S = 2,06 мм², занижение 17,6 % → warning;
 *     замер 1,50 мм → S = 1,77 мм², занижение 29,3 % → danger.
 *  Многопроволочная жила: S = n·π·d²/4.
 */
import { describe, expect, it } from 'vitest';
import {
  areaOfDiameter,
  calcDiameter,
  nominalDiameter,
  statusOfUnderstatement,
} from '@/lib/calc/diameter';

describe('areaOfDiameter', () => {
  it('S = π·d²/4 для d=1,62 мм → ≈2,06 мм²', () => {
    expect(areaOfDiameter(1.62)).toBeCloseTo(2.06, 2);
  });
});

describe('statusOfUnderstatement', () => {
  it('пороги: 10 % / 20 %', () => {
    expect(statusOfUnderstatement(0.1)).toBe('ok');
    expect(statusOfUnderstatement(0.1001)).toBe('warning');
    expect(statusOfUnderstatement(0.2)).toBe('warning');
    expect(statusOfUnderstatement(0.2001)).toBe('danger');
  });
});

describe('calcDiameter', () => {
  it('эталон c: 2,5 мм², d=1,62 мм → S=2,06, занижение 17,6 % → warning', () => {
    const r = calcDiameter({ declaredSectionMm2: 2.5, wireDiameterMm: 1.62, wiresCount: 1 });
    expect(r.actualSectionMm2).toBeCloseTo(2.06, 2);
    expect(r.understatementPercent).toBeCloseTo(17.6, 1);
    expect(r.status).toBe('warning');
    expect(r.nominalDiameterMm).toBe(1.78);
  });

  it('эталон c: 2,5 мм², d=1,50 мм → S=1,77, занижение 29,3 % → danger', () => {
    const r = calcDiameter({ declaredSectionMm2: 2.5, wireDiameterMm: 1.5, wiresCount: 1 });
    expect(r.actualSectionMm2).toBeCloseTo(1.77, 2);
    expect(r.understatementPercent).toBeCloseTo(29.3, 1);
    expect(r.status).toBe('danger');
  });

  it('эталонный диаметр 1,78 мм для 2,5 мм² → ok', () => {
    const r = calcDiameter({ declaredSectionMm2: 2.5, wireDiameterMm: 1.78, wiresCount: 1 });
    expect(r.status).toBe('ok');
    expect(r.understatementPercent).toBeLessThanOrEqual(10);
  });

  it('контроль по сопротивлению: заниженное сечение → R выше нормы ГОСТ 22483-2012', () => {
    const r = calcDiameter({ declaredSectionMm2: 2.5, wireDiameterMm: 1.5, wiresCount: 1 });
    expect(r.resistance?.normOhmPerKm).toBe(7.41);
    expect(r.resistance?.exceeds).toBe(true);
    expect(r.resistance!.expectedOhmPerKm).toBeCloseTo(10.48, 1);
  });

  it('многопроволочная жила: S = n·π·d²/4', () => {
    // 7 проволок по 0,67 мм ≈ 2,47 мм² — почти заявленные 2,5 мм²
    const r = calcDiameter({ declaredSectionMm2: 2.5, wireDiameterMm: 0.67, wiresCount: 7 });
    expect(r.actualSectionMm2).toBeCloseTo(7 * areaOfDiameter(0.67), 6);
    expect(r.status).toBe('ok');
    // Для многопроволочной жилы эталонный диаметр моножилы не показываем
    expect(r.nominalDiameterMm).toBeUndefined();
  });

  it('невалидный ввод → ошибка', () => {
    expect(() =>
      calcDiameter({ declaredSectionMm2: 0, wireDiameterMm: 1.6, wiresCount: 1 }),
    ).toThrowError();
    expect(() =>
      calcDiameter({ declaredSectionMm2: 2.5, wireDiameterMm: 1.6, wiresCount: 0 }),
    ).toThrowError();
  });
});

describe('nominalDiameter (справка, info.md §11)', () => {
  it('2,5 мм² → 1,78 мм', () => {
    expect(nominalDiameter(2.5)).toBe(1.78);
  });
});
