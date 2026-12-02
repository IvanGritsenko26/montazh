/**
 * Эталоны селективности (ТЗ ветки calc-pro):
 *  b) вводной C50 (ЭМ 250–500) vs групповой C16 (ЭМ 80–160): 250 > 160 → ok по КЗ;
 *     вводной C25 (125–250) vs C16 (80–160) → перекрытие → warning;
 *     УЗО 300 мА (тип S) / 30 мА → ok по ПУЭ 7.1.73; УЗО 30/30 → danger.
 */
import { describe, expect, it } from 'vitest';
import {
  calcSelectivity,
  tripZone,
  type BreakerDevice,
  type RcdDevice,
} from '@/lib/calc/selectivity';

const breaker = (ratingA: number, curve: 'B' | 'C' | 'D'): BreakerDevice => ({
  kind: 'breaker',
  ratingA,
  curve,
});

describe('tripZone (ГОСТ IEC 60898-1-2020)', () => {
  it('C16 → 80…160 А', () => {
    const z = tripZone(breaker(16, 'C'));
    expect(z.minA).toBe(80);
    expect(z.maxA).toBe(160);
  });
  it('C50 → 250…500 А', () => {
    const z = tripZone(breaker(50, 'C'));
    expect(z.minA).toBe(250);
    expect(z.maxA).toBe(500);
  });
});

describe('calcSelectivity — пара автоматов', () => {
  it('эталон b: C50 → C16, зоны не перекрываются (250 > 160) → ok', () => {
    const r = calcSelectivity({ upstream: breaker(50, 'C'), downstream: breaker(16, 'C') });
    expect(r.zones?.overlap).toBe(false);
    expect(r.ratingSteps).toBeGreaterThanOrEqual(2);
    expect(r.status).toBe('ok');
    expect(r.suggestions).toHaveLength(0);
  });

  it('эталон b: C25 → C16, зоны перекрываются (125 ≤ 160) → warning', () => {
    const r = calcSelectivity({ upstream: breaker(25, 'C'), downstream: breaker(16, 'C') });
    expect(r.zones?.overlap).toBe(true);
    expect(r.status).toBe('warning');
    // Предложения: повысить вводной (до C40: 200 > 160) или понизить групповой
    const titles = r.suggestions.map((s) => s.title);
    expect(titles.some((t) => t.includes('Повысить вводной'))).toBe(true);
    expect(titles.some((t) => t.includes('Понизить групповой'))).toBe(true);
  });

  it('вводной C50 → C16 при I_кз = 300 А: 300 ≥ 160 и < 500 → ok', () => {
    const r = calcSelectivity({
      upstream: breaker(50, 'C'),
      downstream: breaker(16, 'C'),
      ikzA: 300,
    });
    expect(r.status).toBe('ok');
  });

  it('вводной C25 → C16 при I_кз = 300 А: оба в зоне мгновенного расцепления → danger', () => {
    const r = calcSelectivity({
      upstream: breaker(25, 'C'),
      downstream: breaker(16, 'C'),
      ikzA: 300,
    });
    expect(r.status).toBe('danger');
  });

  it('номинал вводного не больше группового → danger', () => {
    const r = calcSelectivity({ upstream: breaker(16, 'C'), downstream: breaker(16, 'C') });
    expect(r.status).toBe('danger');
    expect(r.checks.find((c) => c.id === 'rating')?.status).toBe('danger');
  });

  it('одна ступень ряда (C20 → C16) → предупреждение по перегрузке', () => {
    const r = calcSelectivity({ upstream: breaker(20, 'C'), downstream: breaker(16, 'C') });
    expect(r.ratingSteps).toBe(1);
    expect(r.checks.find((c) => c.id === 'rating')?.status).toBe('warning');
  });
});

describe('calcSelectivity — пара УЗО (ПУЭ 7.1.73)', () => {
  const rcd = (settingMa: number, selectiveS: boolean): RcdDevice => ({
    kind: 'rcd',
    settingMa,
    selectiveS,
  });

  it('эталон b: 300 мА (тип S) → 30 мА → ok', () => {
    const r = calcSelectivity({ upstream: rcd(300, true), downstream: rcd(30, false) });
    expect(r.status).toBe('ok');
  });

  it('эталон b: 30 мА → 30 мА → danger', () => {
    const r = calcSelectivity({ upstream: rcd(30, false), downstream: rcd(30, false) });
    expect(r.status).toBe('danger');
    expect(r.suggestions.length).toBeGreaterThan(0);
  });

  it('300 мА обычное (без типа S) → 30 мА → warning по времени', () => {
    const r = calcSelectivity({ upstream: rcd(300, false), downstream: rcd(30, false) });
    expect(r.status).toBe('warning');
  });

  it('100 мА (тип S) → 30 мА: 100 ≥ 90 → ok', () => {
    const r = calcSelectivity({ upstream: rcd(100, true), downstream: rcd(30, false) });
    expect(r.status).toBe('ok');
  });
});

describe('calcSelectivity — разнотипная пара', () => {
  it('автомат + УЗО: конкуренции нет → ok', () => {
    const r = calcSelectivity({
      upstream: breaker(50, 'C'),
      downstream: { kind: 'rcd', settingMa: 30, selectiveS: false },
    });
    expect(r.status).toBe('ok');
  });
});
