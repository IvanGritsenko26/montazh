import { describe, expect, it } from 'vitest';
import { planBoard } from '@montazh/calc-core/board';
import { decodePassport, encodePassport, linesFromResult, type PassportData } from '../src/features/share/passport';

describe('ссылка заказчику /p#…', () => {
  const res = planBoard({
    groups: [{ id: 'g1', presetId: 'sockets', count: 2, powerKw: 2.5, lengthM: 15, phases: 1, cosPhi: 0.98, wet: false, motor: false, rcdMode: 'auto', rcbo: false }],
    inputPhases: 1, supplyKw: null, fireRcd: true, priceTier: 'budget',
  });
  const data: PassportData = {
    v: 1, title: 'Щит кв. 12', address: 'ул. Ленина, 5', customer: 'Иванов', date: '02.12.2026', note: '',
    by: { name: 'Сергей', phone: '+7 900', status: 'Самозанятый', inn: '' }, input: '1ф 230 В', lines: linesFromResult(res),
  };

  it('кодирование и раскодирование без потерь (кириллица)', () => {
    expect(decodePassport('#' + encodePassport(data))).toEqual(data);
  });
  it('линии берутся из расчёта щита: автомат, УЗО, марка кабеля', () => {
    expect(data.lines.length).toBe(2);
    expect(data.lines[0]!.c).toMatch(/^ВВГнг\(А\)-LS 3×/);
    expect(data.lines[0]!.r).toMatch(/30 мА/);
  });
  it('битая ссылка не роняет страницу', () => {
    expect(decodePassport('#мусор')).toBeNull();
    expect(decodePassport('')).toBeNull();
  });
});
