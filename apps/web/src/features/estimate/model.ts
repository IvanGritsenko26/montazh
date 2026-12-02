/** Смета: строки, итоги, налоги, надбавки и сборка строк из расчётов (чистые функции). */
import type { BoardResult } from '@montazh/calc-core/board';
import { bomRowTotal } from '@montazh/calc-core/board';
import { ratePrice, WORK_RATES, type Surcharge } from './priceBook';

export type RowKind = 'material' | 'work';

export interface EstimateRow {
  id: string;
  kind: RowKind;
  name: string;
  unit: string;
  qty: number;
  price: number;
  note?: string;
}

export type TaxMode = 'none' | 'npd4' | 'npd6' | 'usn' | 'vat';
export const TAX_LABEL: Record<TaxMode, string> = {
  none: 'Без налога',
  npd4: 'Налог самозанятого 4 % (заказчик — физлицо)',
  npd6: 'Налог самозанятого 6 % (заказчик — организация)',
  usn: 'УСН 6 %',
  vat: 'НДС 20 %',
};
const TAX_RATE: Record<TaxMode, number> = { none: 0, npd4: 0.04, npd6: 0.06, usn: 0.06, vat: 0.2 };

export interface EstimateTotals {
  materials: number;
  works: number;
  surcharge: number;
  subtotal: number;
  tax: number;
  total: number;
}

const money = (v: number) => Math.round(v * 100) / 100;
export const rowSum = (r: EstimateRow) => money(Math.max(0, r.qty) * Math.max(0, r.price));

/**
 * Итоги: надбавки (в %) применяются к работам; налог считается от суммы.
 * НДС 20 % — сверху; налог самозанятого и УСН — выделяются отдельной строкой сверху тоже
 * (пользователь сам решает, перекладывает ли налог на заказчика).
 */
export function totals(rows: EstimateRow[], surcharges: Surcharge[], tax: TaxMode): EstimateTotals {
  const materials = money(rows.filter((r) => r.kind === 'material').reduce((s, r) => s + rowSum(r), 0));
  const works = money(rows.filter((r) => r.kind === 'work').reduce((s, r) => s + rowSum(r), 0));
  const pct = surcharges.reduce((s, x) => s + x.percent, 0);
  const surcharge = money((works * pct) / 100);
  const subtotal = money(materials + works + surcharge);
  const taxV = money(subtotal * TAX_RATE[tax]);
  return { materials, works, surcharge, subtotal, tax: taxV, total: money(subtotal + taxV) };
}

let seq = 0;
const rid = () => `r${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const mid = (r: [number, number]) => Math.round((r[0] + r[1]) / 2 / 10) * 10;

function work(id: string, qty: number, regionK: number, overrides: Record<string, number>, note?: string): EstimateRow | null {
  const rate = WORK_RATES.find((w) => w.id === id);
  if (!rate || qty <= 0) return null;
  return { id: rid(), kind: 'work', name: rate.name, unit: rate.unit, qty, price: ratePrice(rate, regionK, overrides), note };
}

/** Щит → материалы из спецификации (середина диапазона) + работы: бокс, сборка за модуль, расключение, проверка. */
export function rowsFromBoard(res: BoardResult, regionK: number, overrides: Record<string, number> = {}): EstimateRow[] {
  const materials: EstimateRow[] = res.bom.map((b) => ({
    id: rid(), kind: 'material', name: b.name, unit: b.unit, qty: b.qty, price: mid(b.unitRange),
    note: `ориентир ${bomRowTotal(b)[0]}–${bomRowTotal(b)[1]} ₽`,
  }));
  const rcdCount = res.lines.filter((l) => l.rcdMa).length + (res.fireRcdMa ? 1 : 0);
  const works = [
    work('board-box', 1, regionK, overrides),
    work('board-module', res.modulesUsed, regionK, overrides),
    work('line-connect', res.lines.length, regionK, overrides),
    work('test-line', res.lines.length, regionK, overrides),
    work('test-rcd', rcdCount, regionK, overrides),
  ].filter((r): r is EstimateRow => r !== null);
  return [...materials, ...works];
}

/** Прибор/линия → кабель, автомат, УЗО + прокладка и подключение. */
export function rowsFromLine(line: {
  title: string; cableBrand: string; cableMeters: number; breakerLabel: string | null; rcdLabel: string | null;
  cablePrice: number; breakerPrice: number; rcdPrice: number;
}, regionK: number, overrides: Record<string, number> = {}): EstimateRow[] {
  const rows: EstimateRow[] = [
    { id: rid(), kind: 'material', name: `Кабель ${line.cableBrand}`, unit: 'м', qty: Math.ceil(line.cableMeters), price: line.cablePrice, note: line.title },
  ];
  if (line.breakerLabel) rows.push({ id: rid(), kind: 'material', name: `Автомат ${line.breakerLabel}`, unit: 'шт', qty: 1, price: line.breakerPrice, note: line.title });
  if (line.rcdLabel) rows.push({ id: rid(), kind: 'material', name: line.rcdLabel, unit: 'шт', qty: 1, price: line.rcdPrice, note: line.title });
  const w = [
    work('wire-hidden', Math.ceil(line.cableMeters), regionK, overrides, line.title),
    work('line-connect', 1, regionK, overrides, line.title),
    work('appliance', 1, regionK, overrides, line.title),
  ].filter((r): r is EstimateRow => r !== null);
  return [...rows, ...w];
}

export function newRow(kind: RowKind, partial: Partial<EstimateRow> = {}): EstimateRow {
  return { id: rid(), kind, name: '', unit: kind === 'work' ? 'шт' : 'шт', qty: 1, price: 0, ...partial };
}

/** CSV для Excel: разделитель «;», UTF-8 с BOM, десятичная запятая. */
export function toCsv(rows: EstimateRow[], t: EstimateTotals, tax: TaxMode): string {
  const n = (v: number) => String(v).replace('.', ',');
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const head = '№;Раздел;Наименование;Ед.;Кол-во;Цена, ₽;Сумма, ₽;Примечание';
  const body = rows.map((r, i) => [i + 1, r.kind === 'work' ? 'Работы' : 'Материалы', esc(r.name), r.unit, n(r.qty), n(r.price), n(rowSum(r)), esc(r.note ?? '')].join(';'));
  const foot = [
    `;;Итого материалы;;;;${n(t.materials)};`,
    `;;Итого работы;;;;${n(t.works)};`,
    ...(t.surcharge ? [`;;Надбавки;;;;${n(t.surcharge)};`] : []),
    ...(t.tax ? [`;;${TAX_LABEL[tax]};;;;${n(t.tax)};`] : []),
    `;;Итого по смете;;;;${n(t.total)};`,
  ];
  return '﻿' + [head, ...body, ...foot].join('\r\n');
}

/** Цены для строки прибора из norms-data/board (середина диапазона «эконом»). */
export function lineMaterialPrices(
  sectionMm2: number | null, phases: 1 | 3, rcbo: boolean, hasRcd: boolean,
  cablePerM: Record<string, [number, number]>, devices: Record<string, readonly [number, number] | [number, number]>,
): { cablePrice: number; breakerPrice: number; rcdPrice: number } {
  const key = sectionMm2 ? String(sectionMm2) : '2.5';
  const cable = cablePerM[key] ?? cablePerM['2.5']!;
  const d = (k: string) => mid([...(devices[k] ?? [0, 0])] as [number, number]);
  const k5 = phases === 3 ? 5 / 3 : 1; // 5-жильный кабель дороже 3-жильного примерно пропорционально жилам
  return {
    cablePrice: Math.round(mid(cable) * k5),
    breakerPrice: rcbo ? 0 : d(phases === 3 ? 'breaker3p' : 'breaker1p'),
    rcdPrice: !hasRcd ? 0 : rcbo ? d(phases === 3 ? 'rcbo3pN' : 'rcbo1pN') : d(phases === 3 ? 'rcd4p' : 'rcd2p'),
  };
}
