/**
 * Тесты ядра конструктора щита «АВТОРЕЖИМ» (planBoard).
 * Проверяем: подбор автомата и кабеля, УЗО по нормам, утечку 7.1.83,
 * балансировку фаз, вводной автомат, DIN-модули и спецификацию закупки,
 * дифавтоматы (экономия модулей).
 */
import { describe, expect, it } from 'vitest';
import { bomRowTotal, planBoard, type BoardGroupInput, type BoardInput } from '../src/board';

function group(part: Partial<BoardGroupInput> = {}): BoardGroupInput {
  return {
    id: part.id ?? 'g1',
    presetId: part.presetId ?? 'sockets',
    count: 1,
    powerKw: 2.5,
    lengthM: 15,
    phases: 1,
    cosPhi: 0.98,
    wet: false,
    motor: false,
    rcdMode: 'auto',
    rcbo: false,
    ...part,
  };
}

function board(part: Partial<BoardInput> = {}): BoardInput {
  return {
    groups: [group()],
    inputPhases: 1,
    supplyKw: null,
    fireRcd: false,
    priceTier: 'budget',
    ...part,
  };
}

describe('planBoard: линии', () => {
  it('розетки 2,5 кВт: ток ~11,1 А → автомат 13 А (минимальный из ряда), кабель 2,5 мм², УЗО 30 мА по норме', () => {
    const r = planBoard(board());
    expect(r.lines).toHaveLength(1);
    const l = r.lines[0];
    expect(l.breakerA).toBe(13);
    expect(l.sectionMm2).toBe(2.5);
    expect(l.rcdMa).toBe(30);
    expect(l.curve).toBe('C');
    expect(l.warnings.some((w) => w.includes('вне ряда'))).toBe(false);
    // 15 м × 1,15 = 17,25 → 18 м
    expect(l.cableMeters).toBe(18);
    expect(l.normRefs.some((n) => n.label.includes('7.1.79'))).toBe(true);
  });

  it('влажное помещение (ванная, wet: true) → УЗО 10 мА (ПУЭ 7.1.82)', () => {
    const r = planBoard(board({ groups: [group({ presetId: 'bathroom', wet: true })] }));
    expect(r.lines[0].rcdMa).toBe(10);
    expect(r.lines[0].normRefs.some((n) => n.label.includes('7.1.82'))).toBe(true);
  });

  it('двигатель → кривая D', () => {
    const r = planBoard(board({ groups: [group({ presetId: 'workshop' })] }));
    expect(r.lines[0].curve).toBe('D');
  });

  it('длинная линия: утечка против УЗО 10 мА → предупреждение 7.1.83', () => {
    const r = planBoard(board({ groups: [group({ presetId: 'water-heater', wet: true, lengthM: 60 })] }));
    const l = r.lines[0];
    expect(l.leakageMa).not.toBeNull();
    expect(l.leakageOk).toBe(false);
    expect(l.warnings.some((w) => w.includes('7.1.83'))).toBe(true);
  });

  it('rcdMode no: УЗО нет, рекомендуемое — предупреждение для освещения', () => {
    const off = planBoard(board({ groups: [group({ presetId: 'sockets', rcdMode: 'no' })] }));
    expect(off.lines[0].rcdMa).toBeNull();
    const rec = planBoard(board({ groups: [group({ presetId: 'light', rcdMode: 'auto' })] }));
    expect(rec.lines[0].rcdMa).toBeNull();
    expect(rec.lines[0].warnings.some((w) => w.includes('рекомендуется УЗО'))).toBe(true);
  });
});

describe('planBoard: дифавтоматы', () => {
  it('АВДТ 1P+N: 2 модуля вместо 3, в спецификации — дифавтомат, пары автомат+УЗО нет', () => {
    const withPair = planBoard(board());
    const withRcbo = planBoard(board({ groups: [group({ rcbo: true })] }));
    expect(withPair.lines[0].modules).toBe(3);
    expect(withRcbo.lines[0].modules).toBe(2);
    expect(withRcbo.lines[0].rcbo).toBe(true);
    const rcboRows = withRcbo.bom.filter((r) => r.key.startsWith('rcbo-'));
    expect(rcboRows).toHaveLength(1);
    expect(rcboRows[0].name).toContain('Дифавтомат');
    expect(withRcbo.bom.some((r) => r.key.startsWith('breaker-') && r.key !== 'breaker-in')).toBe(false);
    expect(withRcbo.bom.some((r) => r.key.startsWith('rcd-') && r.key !== 'rcd-fire')).toBe(false);
  });

  it('АВДТ не ставится, если УЗО отключено вручную', () => {
    const r = planBoard(board({ groups: [group({ rcbo: true, rcdMode: 'no' })] }));
    expect(r.lines[0].rcbo).toBe(false);
    expect(r.lines[0].rcdMa).toBeNull();
    expect(r.lines[0].modules).toBe(1);
  });
});

describe('planBoard: ввод и фазы', () => {
  it('3ф ввод: однофазные группы распределяются по L1/L2/L3', () => {
    const r = planBoard(board({
      inputPhases: 3,
      groups: [
        group({ id: 'a', presetId: 'hob', powerKw: 7.4 }),
        group({ id: 'b', presetId: 'sockets', powerKw: 2.5 }),
        group({ id: 'c', presetId: 'light', powerKw: 0.6 }),
      ],
    }));
    const phases = r.lines.map((l) => l.phase).sort();
    expect(phases).toEqual(['L1', 'L2', 'L3']);
    expect(r.phaseCurrents).toHaveLength(3);
    expect(r.inputBreakerPoles).toBe(3);
  });

  it('выделенная мощность ограничивает вводной автомат', () => {
    const r = planBoard(board({
      groups: [
        group({ id: 'a', presetId: 'hob', powerKw: 7.4 }),
        group({ id: 'b', presetId: 'sockets', powerKw: 2.5 }),
        group({ id: 'c', presetId: 'sockets', powerKw: 2.5 }),
        group({ id: 'd', presetId: 'washing', powerKw: 2.5 }),
      ],
      supplyKw: 5,
    }));
    expect(r.supplyOk).toBe(false);
    expect(r.warnings.some((w) => w.includes('не хватает'))).toBe(true);
  });
});

describe('planBoard: DIN-рейка и спецификация', () => {
  it('резерв 20 % и бокс подбирается с запасом', () => {
    const r = planBoard(board({
      groups: [group({ presetId: 'sockets' }), group({ presetId: 'light' }), group({ presetId: 'hob' })],
    }));
    // розетки 3 (авт+УЗО) + свет 1 (без УЗО) + варочная 3 = 7 + вводной 2 = 9
    // резерв ceil(9×0,2) = 2 → нужно 11 → бокс 12 модулей
    expect(r.modulesUsed).toBe(9);
    expect(r.modulesReserve).toBe(2);
    expect(r.boxModules).toBe(12);
  });

  it('смета: суммы строк сходятся с итогом, кабель с запасом 15 %', () => {
    const r = planBoard(board({
      groups: [group({ presetId: 'sockets' }), group({ presetId: 'hob' })],
    }));
    const sumMin = r.bom.reduce((s, row) => s + bomRowTotal(row)[0], 0);
    const sumMax = r.bom.reduce((s, row) => s + bomRowTotal(row)[1], 0);
    expect(sumMin).toBe(r.priceMin);
    expect(sumMax).toBe(r.priceMax);
    expect(r.priceMin).toBeGreaterThan(0);
    expect(r.priceMax).toBeGreaterThanOrEqual(r.priceMin);
  });

  it('противопожарное УЗО 300 мА селективное: предупреждение 7.1.73 при групповых 30 мА', () => {
    const r = planBoard(board({ fireRcd: true }));
    expect(r.fireRcdMa).toBe(300);
    expect(r.warnings.some((w) => w.includes('селективное') && w.includes('7.1.73'))).toBe(true);
    const fire = r.bom.find((row) => row.key === 'rcd-fire');
    expect(fire).toBeDefined();
    expect(fire!.name).toContain('300 мА');
  });

  it('два одинаковых групповых автомата схлопываются в одну строку спецификации', () => {
    const r = planBoard(board({
      groups: [group({ id: 'a', count: 2 })],
    }));
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1].title).toContain('№2');
    const breakerRows = r.bom.filter((row) => row.key.startsWith('breaker-1P'));
    expect(breakerRows).toHaveLength(1);
    expect(breakerRows[0].qty).toBe(2);
  });
});
