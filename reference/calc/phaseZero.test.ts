/**
 * Эталоны петли фаза-нуль (info.md §13, ТЗ ветки calc-pro):
 *  a) L=30 м, Cu 2,5 мм² (R0=7,41), Z_внеш=0: Z = 2·30·7,41·1,5/1000 = 0,667 Ом,
 *     I_кз = 220/0,667 = 329,9 А ≥ 160 А (C16: 10·16) → ok.
 *     Тот же случай при L=120 м: Z = 2,668 Ом, I = 82,5 А < 160 → danger.
 *  Эталон дизайна: L=40 м, Cu 2,5, C16, Z_тр=0,3 → Z_п = 1,19 Ом, I_кз = 185 А ✓.
 */
import { describe, expect, it } from 'vitest';
import { calcPhaseZero, findR0, type PhaseZeroInput } from '@/lib/calc/phaseZero';

const base: PhaseZeroInput = {
  lengthM: 30,
  sectionMm2: 2.5,
  material: 'Cu',
  breakerRatingA: 16,
  curve: 'C',
  zExternalOhm: 0,
};

describe('findR0 (ГОСТ 22483-2012)', () => {
  it('медь 2,5 мм² → 7,41 Ом/км', () => {
    expect(findR0('Cu', 2.5)).toBe(7.41);
  });
  it('сечение вне таблицы → ошибка', () => {
    expect(() => findR0('Cu', 1.2)).toThrowError();
  });
});

describe('calcPhaseZero', () => {
  it('эталон a: L=30 м, Cu 2,5, C16, Z_внеш=0 → ok (I_кз ≈ 329,9 А ≥ 160 А)', () => {
    const r = calcPhaseZero(base);
    expect(r.r0OhmPerKm).toBe(7.41);
    expect(r.zLineOhm).toBeCloseTo(0.667, 3);
    expect(r.zTotalOhm).toBeCloseTo(0.667, 3);
    expect(r.iScA).toBeCloseTo(329.9, 1);
    expect(r.requiredIscA).toBe(160);
    expect(r.passes).toBe(true);
    expect(r.status).toBe('ok');
    expect(r.suggestions).toBeUndefined();
  });

  it('эталон a: L=120 м, Cu 2,5, C16, Z_внеш=0 → danger (I_кз ≈ 82,5 А < 160 А)', () => {
    const r = calcPhaseZero({ ...base, lengthM: 120 });
    expect(r.zLineOhm).toBeCloseTo(2.668, 3);
    expect(r.iScA).toBeCloseTo(82.5, 1);
    expect(r.passes).toBe(false);
    expect(r.status).toBe('danger');
    expect(r.suggestions?.rcdRequired).toBe(true);
  });

  it('эталон дизайна: L=40 м, Cu 2,5, C16, Z_тр=0,3 → Z_п=1,19 Ом, I_кз=185 А ✓', () => {
    const r = calcPhaseZero({ ...base, lengthM: 40, zExternalOhm: 0.3 });
    expect(r.zTotalOhm).toBeCloseTo(1.19, 2);
    expect(r.iScA).toBeCloseTo(185, 0);
    expect(r.passes).toBe(true);
    expect(Math.round(r.marginPercent)).toBe(16);
  });

  it('при danger предлагает большее сечение, которое проходит проверку', () => {
    const r = calcPhaseZero({ ...base, lengthM: 120 });
    const bigger = r.suggestions?.biggerSection;
    expect(bigger).toBeDefined();
    expect(bigger!.sectionMm2).toBeGreaterThan(2.5);
    expect(bigger!.iScA).toBeGreaterThanOrEqual(160);
  });

  it('при danger предлагает более мягкий автомат (B10: 5·10 = 50 А < 82,5 А)', () => {
    const r = calcPhaseZero({ ...base, lengthM: 120 });
    const softer = r.suggestions?.softerBreaker;
    expect(softer).toBeDefined();
    expect(softer!.requiredIscA).toBeLessThanOrEqual(r.iScA);
  });

  it('кривая D требует 20·In', () => {
    const r = calcPhaseZero({ ...base, curve: 'D', breakerRatingA: 10 });
    expect(r.requiredIscA).toBe(200);
  });

  it('невалидная длина → ошибка', () => {
    expect(() => calcPhaseZero({ ...base, lengthM: 0 })).toThrowError();
  });
});
