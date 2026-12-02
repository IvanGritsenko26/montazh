import { describe, expect, it } from 'vitest';
import { planBoard } from '@montazh/calc-core/board';
import { newRow, rowsFromBoard, toCsv, totals, type EstimateRow } from '../src/features/estimate/model';
import { ratePrice, WORK_RATES, WALL_TYPES } from '../src/features/estimate/priceBook';

const rows: EstimateRow[] = [
  newRow('material', { name: 'Кабель', unit: 'м', qty: 100, price: 80 }),
  newRow('work', { name: 'Прокладка', unit: 'м', qty: 100, price: 90 }),
];

describe('итоги сметы', () => {
  it('материалы + работы', () => {
    const t = totals(rows, [], 'none');
    expect(t.materials).toBe(8000);
    expect(t.works).toBe(9000);
    expect(t.total).toBe(17000);
  });
  it('надбавки только к работам: 20 % + 30 % от 9000 = 4500', () => {
    const t = totals(rows, [{ id: 'a', label: 'a', percent: 20 }, { id: 'b', label: 'b', percent: 30 }], 'none');
    expect(t.surcharge).toBe(4500);
    expect(t.total).toBe(21500);
  });
  it('НДС 20 % и налог самозанятого 4 % сверху', () => {
    expect(totals(rows, [], 'vat').tax).toBe(3400);
    expect(totals(rows, [], 'npd4').tax).toBe(680);
  });
  it('отрицательные количество и цена не уменьшают итог', () => {
    expect(totals([newRow('work', { qty: -5, price: 100 })], [], 'none').total).toBe(0);
  });
});

describe('смета из щита', () => {
  const res = planBoard({
    groups: [{ id: 'g', presetId: 'sockets', count: 3, powerKw: 2.5, lengthM: 15, phases: 1, cosPhi: 0.98, wet: false, motor: false, rcdMode: 'auto', rcbo: false }],
    inputPhases: 1, supplyKw: null, fireRcd: true, priceTier: 'budget',
  });
  const r = rowsFromBoard(res, 1);
  it('все позиции спецификации щита попадают в материалы', () => {
    expect(r.filter((x) => x.kind === 'material').length).toBe(res.bom.length);
  });
  it('сборка щита считается за модуль', () => {
    const w = r.find((x) => x.name.startsWith('Сборка и подключение щита'))!;
    expect(w.qty).toBe(res.modulesUsed);
    expect(w.price).toBe(600);
  });
  it('региональный коэффициент и своя цена', () => {
    const rate = WORK_RATES.find((w) => w.id === 'board-module')!;
    expect(ratePrice(rate, 1.3, {})).toBe(780);
    expect(ratePrice(rate, 1.3, { 'board-module': 700 })).toBe(700);
  });
});

it('все типы стен присутствуют в расценках (подрозетники)', () => {
  for (const w of WALL_TYPES) expect(WORK_RATES.some((r) => r.id === `box-${w.id}`)).toBe(true);
});

it('CSV: BOM, «;», десятичная запятая', () => {
  const csv = toCsv([newRow('material', { name: 'Кабель "ВВГ"', unit: 'м', qty: 1.5, price: 80.5 })], totals([], [], 'none'), 'none');
  expect(csv.startsWith('﻿№;')).toBe(true);
  expect(csv).toContain('"Кабель ""ВВГ"""');
  expect(csv).toContain(';1,5;80,5;');
});

it('500 строк: пересчёт итогов быстрее 50 мс', () => {
  const many = Array.from({ length: 500 }, (_, i) => newRow(i % 2 ? 'work' : 'material', { qty: i, price: 10 }));
  const t0 = performance.now();
  totals(many, [{ id: 'x', label: 'x', percent: 10 }], 'vat');
  expect(performance.now() - t0).toBeLessThan(50);
});
