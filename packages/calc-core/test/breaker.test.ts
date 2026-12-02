/**
 * Эталонные тесты ядра подбора автомата и УЗО (источник чисел: info.md §7–§8).
 */
import { describe, expect, it } from 'vitest';
import { calcBreaker, calcLeakageMa, calcRcd } from '../src/breaker';

describe('calcBreaker', () => {
  it('I_B = 14 А, I_Z = 21 А (2,5 мм² в трубе) → C16, координация 14 ≤ 16 ≤ 21 ✓', () => {
    const r = calcBreaker({ ib: 14, iz: 21, sectionMm2: 2.5, curve: 'C' });
    expect(r.ratingA).toBe(16);
    expect(r.coordinationOk).toBe(true);
    expect(r.i2Ok).toBe(true);
    expect(r.status).toBe('ok');
    // Кривая C: 5…10·In = 80…160 А
    expect(r.tripMinA).toBe(80);
    expect(r.tripMaxA).toBe(160);
  });

  it('кривые B и D: диапазоны 3…5·In и 10…20·In', () => {
    const b = calcBreaker({ ib: 10, curve: 'B' });
    expect(b.tripMinA).toBe(30);
    expect(b.tripMaxA).toBe(50);
    const d = calcBreaker({ ib: 10, curve: 'D' });
    expect(d.tripMinA).toBe(100);
    expect(d.tripMaxA).toBe(200);
  });

  it('I_B = 20,5 А → ближайший номинал ≥ I_B = 25 А', () => {
    const r = calcBreaker({ ib: 20.5, curve: 'C' });
    expect(r.ratingA).toBe(25);
  });

  it('I_Z < I_B: кабель перегружен ещё до автомата → danger', () => {
    const r = calcBreaker({ ib: 25, iz: 21, sectionMm2: 2.5, curve: 'C' });
    expect(r.status).toBe('danger');
    expect(r.warnings.some((w) => w.includes('перегружен'))).toBe(true);
  });

  it('автомат не защищает кабель: I_B=20,5 А, I_Z=21 → In=25 > 21 → danger', () => {
    const r = calcBreaker({ ib: 20.5, iz: 21, sectionMm2: 2.5, curve: 'C' });
    expect(r.ratingA).toBe(25);
    expect(r.coordinationOk).toBe(false);
    expect(r.status).toBe('danger');
  });

  it('двигатели/сварка при кривой C — рекомендация перейти на D', () => {
    const r = calcBreaker({ ib: 14, curve: 'C', hasMotorLoads: true });
    expect(r.warnings.some((w) => w.includes('кривую D'))).toBe(true);
  });

  it('ток выше 63 А — вне модульного ряда → danger', () => {
    const r = calcBreaker({ ib: 80, curve: 'C' });
    expect(r.ratingA).toBeNull();
    expect(r.status).toBe('danger');
  });
});

describe('calcLeakageMa (ПУЭ 7.1.83)', () => {
  // Эталон (e): 0,4 мА/А + 10 мкА/м
  it('16 А, 40 м → 0,4·16 + 0,01·40 = 6,8 мА', () => {
    expect(calcLeakageMa(16, 40)).toBeCloseTo(6.8, 5);
  });

  it('90 А, 0 м → 36 мА', () => {
    expect(calcLeakageMa(90, 0)).toBeCloseTo(36, 5);
  });
});

describe('calcRcd — эталон (e)', () => {
  it('розетки 16 А, линия 40 м: утечка 6,8 мА ≤ 10 мА (1/3·30) → 30 мА допустимо', () => {
    const r = calcRcd({ location: 'sockets', loadA: 16, lengthM: 40, rcdType: 'A' });
    expect(r.ratingMa).toBe(30);
    expect(r.leakageMa).toBeCloseTo(6.8, 5);
    expect(r.leakageLimitMa).toBeCloseTo(10, 5);
    expect(r.leakageOk).toBe(true);
    expect(r.status).toBe('ok');
  });

  it('нагрузка 90 А: утечка 36 мА > 10 мА → предупреждение по 7.1.83', () => {
    const r = calcRcd({ location: 'sockets', loadA: 90, lengthM: 0, rcdType: 'A' });
    expect(r.leakageMa).toBeCloseTo(36, 5);
    expect(r.leakageOk).toBe(false);
    expect(r.status).toBe('warning');
    expect(r.warnings.some((w) => w.includes('7.1.83') || w.includes('Разбейте группу'))).toBe(true);
  });
});

describe('calcRcd — уставки по месту установки', () => {
  it('ванная: рекомендуется 10 мА, нормативный максимум 30 мА (7.1.48, 7.1.82)', () => {
    const r = calcRcd({ location: 'bathroom', loadA: 10, lengthM: 10, rcdType: 'A' });
    expect(r.ratingMa).toBe(10);
    expect(r.requiredMaxMa).toBe(30);
    expect(r.locationMeta.norm.label).toContain('7.1.48');
  });

  it('улица: 30 мА обязательно (7.1.82)', () => {
    const r = calcRcd({ location: 'outdoor', loadA: 16, lengthM: 20, rcdType: 'A' });
    expect(r.ratingMa).toBe(30);
    expect(r.locationMeta.norm.label).toContain('7.1.82');
  });

  it('ввод: противопожарное 300 мА (7.1.84) + напоминание о селективности', () => {
    const r = calcRcd({ location: 'main', loadA: 40, lengthM: 15, rcdType: 'AC' });
    expect(r.ratingMa).toBe(300);
    expect(r.locationMeta.norm.label).toContain('7.1.84');
    expect(r.warnings.some((w) => w.includes('7.1.73'))).toBe(true);
  });

  it('тип AC на розетках — рекомендация типа A (7.1.78)', () => {
    const r = calcRcd({ location: 'sockets', loadA: 16, lengthM: 25, rcdType: 'AC' });
    expect(r.warnings.some((w) => w.includes('тип A'))).toBe(true);
  });
});
