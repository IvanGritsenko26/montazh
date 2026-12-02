/**
 * Расчётное ядро: конструктор щита «АВТОРЕЖИМ».
 * Собирает щит из типовых групп: ток → кабель (ПУЭ табл. 1.3.6) → автомат
 * (ГОСТ Р 50571.4.43, п. 433.1) → УЗО по месту (ПУЭ 7.1.48/79/82/84) →
 * проверка утечки (ПУЭ 7.1.83) → раскладка по DIN-рейке → спецификация закупки.
 *
 * Доработки против черновой версии: дифавтоматы (АВДТ по ГОСТ IEC 61009)
 * как альтернатива паре «автомат + УЗО» с экономией модулей DIN,
 * корректная спецификация и усиленные предупреждения.
 *
 * Ядро переиспользует существующие расчёты src/lib/calc/cable.ts и breaker.ts.
 */

import {
  calcCable, calcLoadCurrent,
  type ConductorMaterial,
} from './cable';
import { calcLeakageMa } from './breaker';
import { fmt, type EngineStatus } from './common';
import {
  BOARD_EXTRAS, BOARD_GROUP_PRESETS, BOX_SIZES, CABLE_PRICE_PER_M,
  CABLE_SPARE_PERCENT, DEVICE_PRICES, GROUP_CONSUMABLES,
  type BoardGroupPreset, type PriceTier,
} from '@montazh/norms-data/board';

export type { BoardGroupPreset, PriceTier };

export type RcdMode = 'auto' | 'yes' | 'no';

/** Входная группа конструктора. */
export interface BoardGroupInput {
  id: string;
  presetId: string;
  /** Число одинаковых линий в группе */
  count: number;
  /** Мощность одной линии, кВт */
  powerKw: number;
  /** Длина линии в одну сторону, м */
  lengthM: number;
  phases: 1 | 3;
  cosPhi: number;
  /** Особо опасное помещение (ванная, улица) */
  wet: boolean;
  /** Двигатели/сварка — пусковые токи */
  motor: boolean;
  /** Кривая расцепителя: undefined — подобрать по типу нагрузки */
  curve?: 'B' | 'C' | 'D';
  /** УЗО: auto — по норме для типа нагрузки */
  rcdMode: RcdMode;
  /** Дифавтомат (АВДТ) вместо пары «автомат + УЗО» — экономит модули DIN */
  rcbo: boolean;
}

/** Параметры щита целиком. */
export interface BoardInput {
  groups: BoardGroupInput[];
  /** Ввод: 1ф 230 В или 3ф 400 В */
  inputPhases: 1 | 3;
  /** Выделенная мощность, кВт (null — не задана) */
  supplyKw: number | null;
  /** Противопожарное УЗО 300 мА на вводе */
  fireRcd: boolean;
  priceTier: PriceTier;
}

/** Рассчитанная линия щита. */
export interface BoardLine {
  groupId: string;
  title: string;
  /** Фаза при 3ф вводе (для 1ф групп) */
  phase: 'L1' | 'L2' | 'L3' | '3ф';
  powerKw: number;
  ib: number;
  /** Мощность, делённая на cos φ (кВА) — для средневзвешенного cos φ щита */
  cosPhiKw: number;
  sectionMm2: number | null;
  /** Марка кабеля с сечением, напр. «ВВГнг(А)-LS 3×2,5» */
  cableBrand: string;
  /** Метров кабеля с запасом CABLE_SPARE_PERCENT */
  cableMeters: number;
  breakerA: number | null;
  curve: 'B' | 'C' | 'D';
  breakerPoles: 1 | 3;
  /** Уставка дифзащиты, мА (null — дифзащиты нет) */
  rcdMa: number | null;
  rcdType: 'A' | 'AC' | null;
  rcdPoles: 2 | 4 | null;
  /** Линия собрана на дифавтомате (АВДТ), а не на паре «автомат + УЗО» */
  rcbo: boolean;
  leakageMa: number | null;
  leakageOk: boolean | null;
  /** Модулей DIN на линию */
  modules: number;
  warnings: string[];
  /** Ключевые пункты норм по линии */
  normRefs: { label: string; anchor: string }[];
}

/** Строка спецификации закупки. */
export interface BomRow {
  key: string;
  name: string;
  qty: number;
  unit: string;
  /** Диапазон цен за единицу, ₽ */
  unitRange: [number, number];
}

/** Диапазон суммы по строке спецификации, ₽. */
export function bomRowTotal(row: BomRow): [number, number] {
  return [row.qty * row.unitRange[0], row.qty * row.unitRange[1]];
}

/** Итог конструктора щита. */
export interface BoardResult {
  status: EngineStatus;
  /** Ввод щита: 1ф или 3ф — нужен для схемы и фаз */
  inputPhases: 1 | 3;
  lines: BoardLine[];
  /** Суммарный ток всех линий, А */
  totalIb: number;
  /** Суммарная мощность, кВт */
  totalKw: number;
  /** Рекомендуемый вводной автомат, А */
  recommendedInA: number | null;
  inputBreakerPoles: 2 | 3;
  /** Выделенной мощности хватает (null — не задана) */
  supplyOk: boolean | null;
  fireRcdMa: number | null;
  fireRcdPoles: 2 | 4 | null;
  /** Модулей занято аппаратами */
  modulesUsed: number;
  /** Резерв под развитие, модулей (20 %) */
  modulesReserve: number;
  /** Размер бокса из ряда, модулей */
  boxModules: number | null;
  bom: BomRow[];
  priceMin: number;
  priceMax: number;
  warnings: string[];
  /** Разброс по фазам при 3ф вводе: фаза → ток, А */
  phaseCurrents: { phase: string; ib: number }[];
}

const RESERVE_SHARE = 0.2;
/** Коэффициент одновременности для вводного автомата (упрощённо, для щитов бригады). */
const DIVERSITY_FACTOR = 0.7;

function presetById(id: string): BoardGroupPreset {
  return BOARD_GROUP_PRESETS.find((p) => p.id === id) ?? BOARD_GROUP_PRESETS[0];
}

function cableBrand(sectionMm2: number | null, phases: 1 | 3): string {
  if (sectionMm2 === null) return '—';
  return `ВВГнг(А)-LS ${phases === 3 ? 5 : 3}×${String(sectionMm2).replace('.', ',')}`;
}

function cableRange(sectionMm2: number | null): [number, number] {
  const key = sectionMm2 === null ? '' : String(sectionMm2);
  return CABLE_PRICE_PER_M[key] ?? [0, 0];
}

/** Ряд номиналов как number[] (из readonly кортежа данных). */
const RATINGS: number[] = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63];

function nearestRating(a: number): number | null {
  return RATINGS.find((r) => r >= a) ?? null;
}

/**
 * Главная функция: собери щит из групп и верни защиту, раскладку и смету.
 * Прокладка в расчёте — кабель ВВГнг(А)-LS в гофре/штробе (табл. 1.3.6, «в воздухе»),
 * медь, среда +25 °C, без пучка; уточнённые условия — в калькуляторе «Сечение кабеля».
 */
export function planBoard(input: BoardInput): BoardResult {
  const warnings: string[] = [];
  const lines: BoardLine[] = [];
  const onePhase: { line: BoardLine; kw: number }[] = [];

  for (const g of input.groups) {
    const preset = presetById(g.presetId);
    const count = Math.max(1, Math.round(g.count));
    const phases = g.phases;
    const curve: 'B' | 'C' | 'D' = g.curve ?? (g.motor ? 'D' : preset.curve);

    // Решение по дифзащите: норма для типа нагрузки + ручное перекрытие
    const rcdRequired = preset.rcd === 'required';
    const rcdWanted = g.rcdMode === 'yes' || (g.rcdMode === 'auto' && rcdRequired);
    const rcdMa = rcdWanted ? (g.wet ? 10 : 30) : null;
    const rcdPoles: 2 | 4 | null = rcdMa === null ? null : phases === 3 ? 4 : 2;
    const breakerPoles: 1 | 3 = phases === 3 ? 3 : 1;
    // Дифавтомат имеет смысл только там, где дифзащита вообще нужна
    const useRcbo = g.rcbo && rcdMa !== null;

    for (let i = 0; i < count; i++) {
      const lineWarnings: string[] = [];
      const normRefs: { label: string; anchor: string }[] = [];

      const powerKw = Math.max(0, g.powerKw);
      const lengthM = Math.max(0, g.lengthM);

      let sectionMm2: number | null = null;
      let breakerA: number | null = null;
      let ib = 0;

      if (powerKw <= 0) {
        lineWarnings.push('Мощность линии не задана — защита и кабель не подобраны.');
      } else {
        const { ib: computed } = calcLoadCurrent({
          mode: 'power', powerKw, phases, cosPhi: Math.min(1, Math.max(0.5, g.cosPhi)),
        });
        ib = computed;

        // Кабель + автомат по координации I_B ≤ I_n ≤ I_Z (табл. 1.3.6, медь)
        const cableRes = calcCable({
          mode: 'power', powerKw, phases, cosPhi: Math.min(1, Math.max(0.5, g.cosPhi)),
          material: 'cu' as ConductorMaterial, kind: 'cable', column: 'threeCoreInAir',
          ambientC: 25, bundleCount: 1, breakerA: 'auto',
        });
        sectionMm2 = cableRes.sectionMm2;
        breakerA = cableRes.breakerA;
        // Пол сечения по СП 256 п. 12.3 (розетки ≥ 2,5 мм², варочная ≥ 6 мм² и т.д.)
        const minSection = preset.minSectionMm2;
        if (minSection !== undefined && sectionMm2 !== null && sectionMm2 < minSection) {
          sectionMm2 = minSection;
          normRefs.push({ label: 'СП 256, п. 12.3', anchor: 'sp-256-12-3' });
        }
        if (sectionMm2 === null || breakerA === null) {
          lineWarnings.push('Нагрузка вне ряда модульных автоматов 6–63 А — нужна линия в литом корпусе или деление нагрузки.');
        }
        if (cableRes.coordinationOk === false) {
          lineWarnings.push('Координация I_B ≤ I_n ≤ I_Z не сошлась — увеличьте сечение линии.');
        }
        if (g.motor && curve !== 'D') {
          lineWarnings.push('Пусковые токи двигателя: рассмотрите кривую D (10…20·In) — иначе возможны ложные отключения при пуске.');
        }
        normRefs.push({ label: 'ПУЭ табл. 1.3.6', anchor: 'pue-1-3-6' });
        normRefs.push({ label: 'ГОСТ Р 50571.4.43, п. 433.1', anchor: 'gost-50571-433-1' });
      }

      // Утечка линии (ПУЭ 7.1.83): 0,4 мА/А + 10 мкА/м
      let leakageMa: number | null = null;
      let leakageOk: boolean | null = null;
      if (rcdMa !== null && powerKw > 0) {
        leakageMa = calcLeakageMa(ib, lengthM);
        leakageOk = leakageMa <= (rcdMa / 3);
        if (!leakageOk) {
          const hint = g.wet && rcdMa === 10
            ? 'Для УЗО 10 мА утечка высока: поставьте УЗО 30 мА (допустимо по ПУЭ 7.1.82) или разделите линию.'
            : 'Разделите группу на две линии или сократите длину — возможны ложные срабатывания УЗО.';
          lineWarnings.push(`Утечка ${fmt(leakageMa)} мА > 1/3 уставки ${fmt(rcdMa / 3)} мА (ПУЭ 7.1.83). ${hint}`);
        }
        normRefs.push({ label: 'ПУЭ 7.1.83', anchor: 'pue-7-1-83' });
        if (g.wet) normRefs.push({ label: 'ПУЭ 7.1.82', anchor: 'pue-7-1-82' });
        else if (preset.rcd === 'required') normRefs.push({ label: 'ПУЭ 7.1.79', anchor: 'pue-7-1-79' });
      } else if (preset.rcd === 'recommended' && g.rcdMode === 'auto' && powerKw > 0) {
        lineWarnings.push(`${preset.title}: рекомендуется УЗО 30 мА — надёжнее против пожара и поражения током (ПУЭ 7.1.84, прим. к группам освещения влажных комнат).`);
      }

      // Модули DIN: дифавтомат 1P+N = 2, 3P+N = 4; пара «автомат + УЗО» = сумма полюсов
      const modules = useRcbo
        ? (phases === 3 ? 4 : 2)
        : breakerPoles + (rcdPoles ?? 0);
      const line: BoardLine = {
        groupId: g.id,
        title: count > 1 ? `${preset.title} №${i + 1}` : preset.title,
        phase: phases === 3 ? '3ф' : 'L1',
        powerKw,
        ib,
        cosPhiKw: powerKw / Math.min(1, Math.max(0.5, g.cosPhi)),
        sectionMm2,
        cableBrand: cableBrand(sectionMm2, phases),
        cableMeters: sectionMm2 === null ? 0 : Math.ceil(lengthM * (1 + CABLE_SPARE_PERCENT / 100)),
        breakerA,
        curve,
        breakerPoles,
        rcdMa,
        rcdType: rcdMa !== null ? 'A' : null,
        rcdPoles: useRcbo ? null : rcdPoles,
        rcbo: useRcbo,
        leakageMa,
        leakageOk,
        modules,
        warnings: lineWarnings,
        normRefs,
      };
      lines.push(line);
      if (phases === 1 && input.inputPhases === 3) onePhase.push({ line, kw: powerKw });
    }
  }

  // Распределение 1ф линий по фазам (жадно — на самую лёгкую фазу)
  const phaseCurrents: { phase: string; ib: number }[] = [];
  if (input.inputPhases === 3) {
    const load = [0, 0, 0];
    const sorted = [...onePhase].sort((a, b) => b.kw - a.kw);
    for (const { line, kw } of sorted) {
      const idx = load.indexOf(Math.min(...load));
      load[idx] += kw;
      line.phase = `L${idx + 1}` as 'L1' | 'L2' | 'L3';
    }
    for (let i = 0; i < 3; i++) phaseCurrents.push({ phase: `L${i + 1}`, ib: load[i] });
    const skew = Math.max(...load) - Math.min(...load);
    if (onePhase.length > 0 && skew > 3) {
      warnings.push(`Фазы загружены неравномерно (разброс ${fmt(skew, 1)} кВт) — перераспределите группы, чтобы ноль не грелся, а вводной не выбивало.`);
    }
  }

  const totalKw = lines.reduce((s, l) => s + l.powerKw, 0);
  const totalIb = lines.reduce((s, l) => s + l.ib, 0);

  // Вводной автомат: сумма мощностей × коэффициент одновременности
  const inputBreakerPoles: 2 | 3 = input.inputPhases === 3 ? 3 : 2;
  let recommendedInA: number | null = null;
  let supplyOk: boolean | null = null;
  // Средневзвешенный по мощности cos φ: cos = ΣP / Σ(P/cosφ)
  const equivKva = lines.reduce((s, l) => s + (l.cosPhiKw ?? 0), 0);
  const totalCosPhi = totalKw > 0 && equivKva > 0 ? totalKw / equivKva : 0.95;

  if (totalKw > 0) {
    const diversified = totalKw * DIVERSITY_FACTOR;
    const ibIn = input.inputPhases === 3
      ? (diversified * 1000) / (Math.sqrt(3) * 380 * (totalCosPhi || 0.95))
      : (diversified * 1000) / (230 * (totalCosPhi || 0.95));
    recommendedInA = nearestRating(ibIn);
    if (recommendedInA === null) {
      warnings.push('Суммарная нагрузка выше ряда модульных автоматов 63 А — вводной нужен в литом корпусе (это уже ВРУ/ГРЩ, не квартирный щит).');
    }
    if (input.supplyKw !== null && input.supplyKw > 0) {
      const ibSupply = input.inputPhases === 3
        ? (input.supplyKw * 1000) / (Math.sqrt(3) * 380 * 0.95)
        : (input.supplyKw * 1000) / (230 * 0.95);
      supplyOk = ibIn <= ibSupply;
      if (!supplyOk) {
        warnings.push(`Выделенной мощности ${fmt(input.supplyKw, 1)} кВт не хватает на перечисленные нагрузки (нужно ~${fmt(diversified, 1)} кВт с одновременностью 0,7) — уберите часть групп или согласуйте большую мощность.`);
      }
      const supplyCap = nearestRating(ibSupply);
      if (recommendedInA !== null && supplyCap !== null && recommendedInA > supplyCap) {
        recommendedInA = supplyCap;
        warnings.push(`Вводной автомат ограничен выделенной мощностью: ${fmt(supplyCap, 0)} А.`);
      }
    }
  }

  // Противопожарное УЗО 300 мА (ПУЭ 7.1.84), селективное S
  const fireRcdMa = input.fireRcd && (recommendedInA !== null || lines.length > 0) ? 300 : null;
  const fireRcdPoles: 2 | 4 | null = fireRcdMa === null ? null : input.inputPhases === 3 ? 4 : 2;
  if (fireRcdMa !== null) {
    const has30 = lines.some((l) => l.rcdMa === 30);
    if (has30) {
      warnings.push('Противопожарное УЗО берите селективное (тип S): уставка 300 мА и задержка ≥ 3× к групповым 30 мА — иначе при утечке щит будет гаснуть целиком (ПУЭ 7.1.73).');
    }
  }

  // DIN-рейка
  const modulesUsed = lines.reduce((s, l) => s + l.modules, 0)
    + (recommendedInA !== null ? inputBreakerPoles : 0)
    + (fireRcdPoles ?? 0);
  const modulesReserve = modulesUsed > 0 ? Math.ceil(modulesUsed * RESERVE_SHARE) : 0;
  const box = BOX_SIZES.find((b) => b.modules >= modulesUsed + modulesReserve) ?? null;
  if (box === null && modulesUsed > 0) {
    warnings.push('Щит больше 72 модулей — берите несколько боксов или шкаф навесной большой серии.');
  }

  // ===== Спецификация закупки =====
  const bom: BomRow[] = [];
  let priceMin = 0;
  let priceMax = 0;
  const premium = input.priceTier === 'premium';

  const pushRow = (key: string, name: string, qty: number, unit: string, range: [number, number]) => {
    if (qty <= 0) return;
    bom.push({ key, name, qty, unit, unitRange: range });
    priceMin += qty * range[0];
    priceMax += qty * range[1];
  };

  // Кабель по сечениям
  const cableBySection = new Map<number, number>();
  for (const l of lines) {
    if (l.sectionMm2 !== null && l.cableMeters > 0) {
      cableBySection.set(l.sectionMm2, (cableBySection.get(l.sectionMm2) ?? 0) + l.cableMeters);
    }
  }
  for (const [section, meters] of [...cableBySection.entries()].sort((a, b) => a[0] - b[0])) {
    pushRow(
      `cable-${section}`,
      `Кабель ВВГнг(А)-LS 3×${String(section).replace('.', ',')} (медь)`,
      meters, 'м', cableRange(section),
    );
  }

  // Автоматы по номиналам (линии на дифавтоматах сюда не попадают)
  const breakersByRating = new Map<string, number>(); // «1P-16-C» → шт
  for (const l of lines) {
    if (l.breakerA === null || l.rcbo) continue;
    const key = `${l.breakerPoles}P-${l.breakerA}-${l.curve}`;
    breakersByRating.set(key, (breakersByRating.get(key) ?? 0) + 1);
  }
  for (const [key, qty] of [...breakersByRating.entries()].sort()) {
    const [poles, rating, curve] = key.split('-');
    pushRow(
      `breaker-${key}`,
      `Автоматический выключатель ${poles} ${rating} А, кривая ${curve}`,
      qty, 'шт',
      poles === '3P'
        ? (premium ? DEVICE_PRICES.breaker3pPremium : DEVICE_PRICES.breaker3p)
        : (premium ? DEVICE_PRICES.breaker1pPremium : DEVICE_PRICES.breaker1p),
    );
  }

  // УЗО по уставкам (для линий на дифавтоматах — отдельные УЗО не закупаются)
  const rcdsByKey = new Map<string, number>();
  for (const l of lines) {
    if (l.rcdMa === null || l.rcdPoles === null || l.rcbo) continue;
    const key = `${l.rcdPoles}P-${l.rcdMa}`;
    rcdsByKey.set(key, (rcdsByKey.get(key) ?? 0) + 1);
  }
  for (const [key, qty] of [...rcdsByKey.entries()].sort()) {
    const [poles, ma] = key.split('-');
    pushRow(
      `rcd-${key}`,
      `УЗО ${poles} ${ma} мА, тип A`,
      qty, 'шт',
      poles === '4P'
        ? (premium ? DEVICE_PRICES.rcd4pPremium : DEVICE_PRICES.rcd4p)
        : (premium ? DEVICE_PRICES.rcd2pPremium : DEVICE_PRICES.rcd2p),
    );
  }

  // Дифавтоматы (АВДТ) по уставкам
  const rcbosByKey = new Map<string, { poles: '1P+N' | '3P+N'; rating: number | null; ma: number; count: number }>();
  for (const l of lines) {
    if (!l.rcbo) continue;
    const key = `${l.breakerPoles === 3 ? '3P+N' : '1P+N'}-${l.breakerA ?? '—'}-${l.rcdMa}`;
    const entry = rcbosByKey.get(key) ?? {
      poles: l.breakerPoles === 3 ? '3P+N' as const : '1P+N' as const,
      rating: l.breakerA, ma: l.rcdMa ?? 30, count: 0,
    };
    entry.count += 1;
    rcbosByKey.set(key, entry);
  }
  for (const [key, e] of [...rcbosByKey.entries()].sort()) {
    void key;
    pushRow(
      `rcbo-${key}`,
      `Дифавтомат (АВДТ) ${e.poles} ${e.rating !== null ? `${e.rating} А` : ''} ${e.ma} мА, тип A`,
      e.count, 'шт',
      e.poles === '3P+N'
        ? (premium ? DEVICE_PRICES.rcbo3pNPremium : DEVICE_PRICES.rcbo3pN)
        : (premium ? DEVICE_PRICES.rcbo1pNPremium : DEVICE_PRICES.rcbo1pN),
    );
  }

  // Ввод + противопожарное УЗО
  if (recommendedInA !== null) {
    pushRow(
      'breaker-in',
      `Вводной автомат ${inputBreakerPoles}P ${recommendedInA} А`,
      1, 'шт',
      input.inputPhases === 3
        ? (premium ? DEVICE_PRICES.breakerIn3pPremium : DEVICE_PRICES.breakerIn3p)
        : (premium ? DEVICE_PRICES.breakerIn2pPremium : DEVICE_PRICES.breakerIn2p),
    );
  }
  if (fireRcdMa !== null && fireRcdPoles !== null) {
    pushRow(
      'rcd-fire',
      `Противопожарное УЗО ${fireRcdPoles}P 300 мА, селективное (тип S)`,
      1, 'шт',
      input.inputPhases === 3
        ? (premium ? DEVICE_PRICES.rcdFire4pPremium : DEVICE_PRICES.rcdFire4p)
        : (premium ? DEVICE_PRICES.rcdFire2pPremium : DEVICE_PRICES.rcdFire2p),
    );
  }

  // Бокс
  if (box !== null) {
    const boxRow = BOX_SIZES.find((b) => b.modules === box.modules);
    pushRow(
      `box-${box.modules}`,
      `Щит навесной на ${box.modules} модулей (DIN-рейки, шины N и PE в комплекте)`,
      1, 'шт', premium ? boxRow!.premium : boxRow!.budget,
    );
  }

  // Расходники и мелочёвка
  const linesCount = lines.length;
  pushRow(
    'consumables',
    'Расходники по линиям (гофра, крепёж, клеммы, маркировка)',
    linesCount, 'лин', GROUP_CONSUMABLES,
  );
  if (linesCount > 0) {
    pushRow('extras', 'Шины N/PE, клеммные блоки, стяжки на щит', 1, 'компл', BOARD_EXTRAS);
  }

  const status: EngineStatus = lines.length === 0
    ? 'warning'
    : lines.some((l) => l.warnings.some((w) => w.includes('вне ряда') || w.includes('не сошлась')))
      ? 'danger'
      : warnings.length > 0 || lines.some((l) => l.warnings.length > 0)
        ? 'warning'
        : 'ok';

  return {
    status,
    inputPhases: input.inputPhases,
    lines,
    totalIb,
    totalKw,
    recommendedInA,
    inputBreakerPoles,
    supplyOk,
    fireRcdMa,
    fireRcdPoles,
    modulesUsed,
    modulesReserve,
    boxModules: box?.modules ?? null,
    bom,
    priceMin,
    priceMax,
    warnings,
    phaseCurrents,
  };
}
