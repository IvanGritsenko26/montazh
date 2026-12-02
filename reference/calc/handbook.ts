/**
 * Нормативный справочник СП52 — структурированные карточки норм для страницы /norms.
 * Все тексты и числа — строго из /mnt/agents/output/info.md (проверено 31.10.2026).
 * Табличные данные импортируются из src/data/norms/* (единый источник чисел),
 * здесь они только раскладываются в строки для рендера. Ничего не выдумано:
 * чего нет в info.md, того нет в справочнике (поэтому пунктов 1.3.8, 1.3.9,
 * 1.3.11 ПУЭ в каталоге нет — данных по ним в info.md нет; условия таблиц — п. 1.3.10).
 */
import {
  PUE_1_3_4_COPPER_WIRE,
  PUE_1_3_5_ALUMINIUM_WIRE,
  PUE_1_3_6_COPPER_CABLE,
  PUE_1_3_7_ALUMINIUM_CABLE,
  PUE_1_3_7_FOUR_CORE_FACTOR,
  PUE_1_3_12_BUNDLE_DERATING,
  PUE_1_3_3_TEMP_CORRECTION_65C,
  PUE_1_3_3_TEMP_CORRECTION_70C,
  PUE_1_3_10_TABLE_CONDITIONS,
  BREAKER_RATINGS_A,
  BREAKER_CURVES,
  BREAKER_BREAKING_CAPACITY_KA,
  RCD_RATINGS_MA,
  PUE_1_7_79_DISCONNECT_TIMES_S,
  PUE_7_1_73_SELECTIVITY_FACTOR,
  PUE_7_1_83_LEAKAGE,
  GOST_22483_COPPER_RESISTANCE,
  GOST_22483_ALUMINIUM_RESISTANCE,
  NOMINAL_CORE_DIAMETERS_MM,
  PHASE_ZERO_HEATING_FACTOR,
  GOST_50571_5_52_VOLTAGE_DROP_LIMITS,
  LONG_LINE_ALLOWANCE,
  GOST_32144_VOLTAGE_DEVIATION,
  SP_256_GROUP_LINES,
} from '@/lib/calc/norms';

/** Дата проверки редакций (info.md, шапка). */
export const HANDBOOK_CHECKED_AT = '31.10.2026';

/** Десятичный разделитель — запятая (русская типографика). */
function fmt(n: number): string {
  return String(n).replace('.', ',');
}

/** Ячейка таблицы: число/строка или null (прочерк в норме). */
export type NormCell = string | null;

/** Таблица внутри карточки нормы (моно-таблица, design.md 6.9). */
export interface NormTable {
  /** Подпись таблицы (необязательно) */
  title?: string;
  /** Заголовок первой колонки (сечение, способ и т.п.) */
  firstColumn: string;
  /** Заголовки остальных колонок */
  columns: string[];
  /** Строки: первая ячейка — значение первой колонки, далее по columns */
  rows: NormCell[][];
}

/** Ссылка «используется в расчётах» на калькулятор. */
export interface NormUsedIn {
  label: string;
  to: string;
}

/** Карточка нормы (пункт документа). */
export interface NormCard {
  /** Стабильный anchor-id для deep-link /norms#<id> */
  id: string;
  /** Идентификатор документа */
  docId: string;
  /** Номер пункта для шапки и поиска: «табл. 1.3.4», «п. 7.1.79», «прил. G» */
  point: string;
  /** Заголовок карточки */
  title: string;
  /** Абзацы основного текста */
  body?: string[];
  /** Маркированный список ключевых положений */
  facts?: string[];
  /** Таблицы (числа — только из src/data/norms) */
  tables?: NormTable[];
  /** Примечание под таблицами */
  note?: string;
  /** Теги для поиска (синонимы, ключевые слова) */
  tags: string[];
  /** Где используется пункт (чипы-ссылки на калькуляторы) */
  usedIn?: NormUsedIn[];
}

/** Документ справочника (группа карточек). */
export interface NormDoc {
  id: string;
  /** Короткое название для чипов и шапок */
  short: string;
  /** Полное название */
  title: string;
  /** Редакция (Caption mono) */
  edition: string;
  /** Статус документа */
  status: 'действует';
}

/**
 * Каталог документов (info.md §0, порядок — по norms.md §2).
 */
export const NORM_DOCS: NormDoc[] = [
  {
    id: 'pue',
    short: 'ПУЭ 7 изд.',
    title: 'ПУЭ, 7-е издание — гл. 1.3, 1.7, 3.1, 7.1',
    edition: 'изм. 2017–2024 (приказы Минэнерго)',
    status: 'действует',
  },
  {
    id: 'sp-256',
    short: 'СП 256',
    title: 'СП 256.1325800.2016 «Электроустановки жилых и общественных зданий»',
    edition: 'изм. № 1–8; изм. № 9 в разработке (уведомление Росстандарта 08.2025)',
    status: 'действует',
  },
  {
    id: 'gost-50571-5-52',
    short: 'ГОСТ Р 50571.5.52',
    title: 'ГОСТ Р 50571.5.52-2011 (МЭК 60364-5-52:2009)',
    edition: 'действует',
    status: 'действует',
  },
  {
    id: 'gost-50571-4-43',
    short: 'ГОСТ Р 50571.4.43',
    title: 'ГОСТ Р 50571.4.43-2012 «Защита от сверхтока»',
    edition: 'действует',
    status: 'действует',
  },
  {
    id: 'sp-52',
    short: 'СП 52.13330',
    title: 'СП 52.13330.2016 «Естественное и искусственное освещение»',
    edition: 'Изм. № 1 (2020), Изм. № 2 (2022)',
    status: 'действует',
  },
  {
    id: 'gost-32144',
    short: 'ГОСТ 32144',
    title: 'ГОСТ 32144-2013 «Качество электрической энергии»',
    edition: 'действует',
    status: 'действует',
  },
  {
    id: 'gost-60898',
    short: 'ГОСТ IEC 60898-1',
    title: 'ГОСТ IEC 60898-1-2020 (автоматические выключатели бытовые)',
    edition: 'действует',
    status: 'действует',
  },
  {
    id: 'gost-22483',
    short: 'ГОСТ 22483',
    title: 'ГОСТ 22483-2012 (МЭК 60228, жилы кабелей)',
    edition: 'действует',
    status: 'действует',
  },
];

/** Колонки таблиц 1.3.4/1.3.5 ПУЭ (провода и шнуры) — из info.md §1. */
const WIRE_COLUMNS = [
  'Открыто',
  'Два однож. в трубе',
  'Три однож. в трубе',
  'Четыре однож. в трубе',
  'Один двухж. в трубе',
  'Один трёхж. в трубе',
];

/** Колонки таблиц 1.3.6/1.3.7 ПУЭ (кабели до 1 кВ) — из info.md §3. */
const CABLE_COLUMNS = [
  'Однож. в воздухе',
  'Двухж. в воздухе',
  'Двухж. в земле',
  'Трёхж. в воздухе',
  'Трёхж. в земле',
];

const ARRANGEMENT_LABEL: Record<string, string> = {
  multilayer: 'Многослойно и пучками',
  'single-layer': 'Однослойно',
};

/**
 * Карточки справочника. Тексты пунктов — по info.md §§7–12,
 * таблицы — из src/data/norms (info.md §§1–6, 9–11).
 */
export const NORM_CARDS: NormCard[] = [
  // ===== ПУЭ, 7-е издание =====
  {
    id: 'pue-1-3-4',
    docId: 'pue',
    point: 'табл. 1.3.4',
    title: 'Допустимые длительные токи: провода и шнуры с медными жилами (ПВХ/резина)',
    body: [
      'Длительно допустимые токи (А) для проводов и шнуров с медными жилами с ПВХ и резиновой изоляцией — по способам прокладки.',
      `Условия таблицы (п. 1.3.10): жилы +${PUE_1_3_10_TABLE_CONDITIONS.coreTempC} °C, воздух +${PUE_1_3_10_TABLE_CONDITIONS.airTempC} °C, земля +${PUE_1_3_10_TABLE_CONDITIONS.groundTempC} °C.`,
    ],
    tables: [
      {
        firstColumn: 'Сечение, мм²',
        columns: WIRE_COLUMNS,
        rows: PUE_1_3_4_COPPER_WIRE.map((r) => [
          fmt(r.section),
          r.open === null ? null : fmt(r.open),
          r.twoSingleInTube === null ? null : fmt(r.twoSingleInTube),
          r.threeSingleInTube === null ? null : fmt(r.threeSingleInTube),
          r.fourSingleInTube === null ? null : fmt(r.fourSingleInTube),
          r.oneTwoCoreInTube === null ? null : fmt(r.oneTwoCoreInTube),
          r.oneThreeCoreInTube === null ? null : fmt(r.oneThreeCoreInTube),
        ]),
      },
    ],
    tags: ['ток', 'сечение', 'медь', 'провод', 'шнур', 'пвх', 'резина', 'прокладка', 'труба', 'открыто', 'ввг', 'нагрузка', 'кабель'],
    usedIn: [
      { label: 'Сечение кабеля', to: '/calc/cable' },
      { label: 'Автомат и УЗО', to: '/calc/breaker' },
      { label: 'Шаблоны квартиры', to: '/calc/apartment' },
    ],
  },
  {
    id: 'pue-1-3-5',
    docId: 'pue',
    point: 'табл. 1.3.5',
    title: 'Допустимые длительные токи: провода с алюминиевыми жилами (ПВХ/резина)',
    body: [
      'Длительно допустимые токи (А) для проводов с алюминиевыми жилами. Колонки — те же способы прокладки, что в табл. 1.3.4.',
      `Условия таблицы (п. 1.3.10): жилы +${PUE_1_3_10_TABLE_CONDITIONS.coreTempC} °C, воздух +${PUE_1_3_10_TABLE_CONDITIONS.airTempC} °C, земля +${PUE_1_3_10_TABLE_CONDITIONS.groundTempC} °C.`,
    ],
    tables: [
      {
        firstColumn: 'Сечение, мм²',
        columns: WIRE_COLUMNS,
        rows: PUE_1_3_5_ALUMINIUM_WIRE.map((r) => [
          fmt(r.section),
          r.open === null ? null : fmt(r.open),
          r.twoSingleInTube === null ? null : fmt(r.twoSingleInTube),
          r.threeSingleInTube === null ? null : fmt(r.threeSingleInTube),
          r.fourSingleInTube === null ? null : fmt(r.fourSingleInTube),
          r.oneTwoCoreInTube === null ? null : fmt(r.oneTwoCoreInTube),
          r.oneThreeCoreInTube === null ? null : fmt(r.oneThreeCoreInTube),
        ]),
      },
    ],
    tags: ['ток', 'сечение', 'алюминий', 'провод', 'прокладка', 'труба', 'нагрузка', 'старой фонд', 'аввг'],
    usedIn: [{ label: 'Сечение кабеля', to: '/calc/cable' }],
  },
  {
    id: 'pue-1-3-6',
    docId: 'pue',
    point: 'табл. 1.3.6',
    title: 'Допустимые длительные токи: кабели с медными жилами (до 1 кВ)',
    body: [
      'Длительно допустимые токи (А) для кабелей с медными жилами до 1 кВ — в воздухе и в земле.',
      `Условия таблицы (п. 1.3.10): жилы +${PUE_1_3_10_TABLE_CONDITIONS.coreTempC} °C, воздух +${PUE_1_3_10_TABLE_CONDITIONS.airTempC} °C, земля +${PUE_1_3_10_TABLE_CONDITIONS.groundTempC} °C.`,
    ],
    tables: [
      {
        firstColumn: 'Сечение, мм²',
        columns: CABLE_COLUMNS,
        rows: PUE_1_3_6_COPPER_CABLE.map((r) => [
          fmt(r.section),
          r.singleInAir === null ? null : fmt(r.singleInAir),
          r.twoCoreInAir === null ? null : fmt(r.twoCoreInAir),
          r.twoCoreInGround === null ? null : fmt(r.twoCoreInGround),
          r.threeCoreInAir === null ? null : fmt(r.threeCoreInAir),
          r.threeCoreInGround === null ? null : fmt(r.threeCoreInGround),
        ]),
      },
    ],
    tags: ['ток', 'сечение', 'медь', 'кабель', 'земля', 'воздух', 'траншея', 'ввг', 'прокладка', 'ввод'],
    usedIn: [{ label: 'Сечение кабеля', to: '/calc/cable' }],
  },
  {
    id: 'pue-1-3-7',
    docId: 'pue',
    point: 'табл. 1.3.7',
    title: 'Допустимые длительные токи: кабели с алюминиевыми жилами (до 1 кВ)',
    body: [
      'Длительно допустимые токи (А) для кабелей с алюминиевыми жилами до 1 кВ. Колонки те же, что у табл. 1.3.6.',
      `Условия таблицы (п. 1.3.10): жилы +${PUE_1_3_10_TABLE_CONDITIONS.coreTempC} °C, воздух +${PUE_1_3_10_TABLE_CONDITIONS.airTempC} °C, земля +${PUE_1_3_10_TABLE_CONDITIONS.groundTempC} °C.`,
    ],
    note: `Для четырёхжильных кабелей с пластмассовой изоляцией — коэффициент ${fmt(PUE_1_3_7_FOUR_CORE_FACTOR)} к токам трёхжильных.`,
    tables: [
      {
        firstColumn: 'Сечение, мм²',
        columns: CABLE_COLUMNS,
        rows: PUE_1_3_7_ALUMINIUM_CABLE.map((r) => [
          fmt(r.section),
          r.singleInAir === null ? null : fmt(r.singleInAir),
          r.twoCoreInAir === null ? null : fmt(r.twoCoreInAir),
          r.twoCoreInGround === null ? null : fmt(r.twoCoreInGround),
          r.threeCoreInAir === null ? null : fmt(r.threeCoreInAir),
          r.threeCoreInGround === null ? null : fmt(r.threeCoreInGround),
        ]),
      },
    ],
    tags: ['ток', 'сечение', 'алюминий', 'кабель', 'земля', 'воздух', 'аввг', 'четырёхжильный'],
    usedIn: [{ label: 'Сечение кабеля', to: '/calc/cable' }],
  },
  {
    id: 'pue-1-3-3',
    docId: 'pue',
    point: 'табл. 1.3.3',
    title: 'Поправочные коэффициенты на температуру среды',
    body: [
      'Поправки к длительно допустимым токам при температуре среды, отличной от условной +25 °C.',
      'Применяются к токам таблиц 1.3.4–1.3.7 при прокладке в жарком или холодном климате.',
    ],
    tables: [
      {
        title: 'Температура среды, °C → коэффициент',
        firstColumn: 'Жилы',
        columns: PUE_1_3_3_TEMP_CORRECTION_65C.map((p) => (p.ambient > 0 ? `+${p.ambient}` : String(p.ambient))),
        rows: [
          ['+65 °C (ПВХ)', ...PUE_1_3_3_TEMP_CORRECTION_65C.map((p) => fmt(p.factor))],
          ['+70 °C (сшитый полиэтилен и др.)', ...PUE_1_3_3_TEMP_CORRECTION_70C.map((p) => fmt(p.factor))],
        ],
      },
    ],
    tags: ['температура', 'поправка', 'коэффициент', 'жара', 'климат', 'пвх', 'сшитый полиэтилен', 'коррекция'],
    usedIn: [{ label: 'Сечение кабеля', to: '/calc/cable' }],
  },
  {
    id: 'pue-1-3-10',
    docId: 'pue',
    point: 'п. 1.3.10',
    title: 'Условия таблиц допустимых токов',
    body: [
      `Таблицы 1.3.4–1.3.7 приведены для условий: жилы +${PUE_1_3_10_TABLE_CONDITIONS.coreTempC} °C, воздух +${PUE_1_3_10_TABLE_CONDITIONS.airTempC} °C, земля +${PUE_1_3_10_TABLE_CONDITIONS.groundTempC} °C.`,
      'При других температурах среды применяются поправки табл. 1.3.3, при прокладке пучками — снижающие коэффициенты табл. 1.3.12.',
    ],
    tags: ['условия', 'температура', 'жилы', 'воздух', 'земля', 'таблицы токов'],
    usedIn: [{ label: 'Сечение кабеля', to: '/calc/cable' }],
  },
  {
    id: 'pue-1-3-12',
    docId: 'pue',
    point: 'табл. 1.3.12',
    title: 'Снижающие коэффициенты при прокладке в коробах пучками',
    body: [
      'Снижающие коэффициенты для проводов и кабелей, прокладываемых в коробах пучками (многослойно и однослойно).',
    ],
    tables: [
      {
        firstColumn: 'Способ',
        columns: ['Одножильных', 'Многожильных', 'Коэфф. (k_исп ≤ 0,7)', 'Коэфф. (k_исп > 0,7)'],
        rows: PUE_1_3_12_BUNDLE_DERATING.map((r) => [
          ARRANGEMENT_LABEL[r.arrangement] ?? r.arrangement,
          r.singleCoreCount,
          r.multiCoreCount,
          r.factorLowUtilization === null ? null : fmt(r.factorLowUtilization),
          r.factorHighUtilization === null ? null : fmt(r.factorHighUtilization),
        ]),
      },
    ],
    tags: ['пучок', 'короб', 'снижающий коэффициент', 'лоток', 'группа кабелей', 'прокладка'],
    usedIn: [{ label: 'Сечение кабеля', to: '/calc/cable' }],
  },
  {
    id: 'pue-3-1-4',
    docId: 'pue',
    point: 'п. 3.1.4',
    title: 'Автомат защищает кабель, а не нагрузку',
    body: [
      'Номинал автомата выбирается по длительно допустимому току защищаемого проводника.',
      'Практический вывод: сначала выбирают сечение кабеля (табл. 1.3.4–1.3.7 с поправками), затем автомат с I_n ≤ I_Z — см. правило координации ГОСТ Р 50571.4.43-2012, п. 433.1.',
    ],
    tags: ['автомат', 'выключатель', 'защита кабеля', 'номинал', 'сверхток', 'перегрузка'],
    usedIn: [
      { label: 'Автомат и УЗО', to: '/calc/breaker' },
      { label: 'Сечение кабеля', to: '/calc/cable' },
    ],
  },
  {
    id: 'pue-1-7-79',
    docId: 'pue',
    point: 'п. 1.7.79',
    title: 'Время автоматического отключения питания',
    body: ['Нормируемое время автоматического отключения питания при повреждении изоляции.'],
    facts: [
      `${fmt(PUE_1_7_79_DISCONNECT_TIMES_S.socket230V)} с — для цепей 220/230 В (розетки до 32 А)`,
      `${fmt(PUE_1_7_79_DISCONNECT_TIMES_S.distribution)} с — для распределительных цепей`,
    ],
    tags: ['отключение', '0,4', 'время', 'петля фаза-нуль', 'кз', 'короткое замыкание', 'защита', 'заземление'],
    usedIn: [{ label: 'Петля фаза-нуль', to: '/calc/phase-zero' }],
  },
  {
    id: 'pue-7-1-48',
    docId: 'pue',
    point: 'п. 7.1.48',
    title: 'Розетки в ванных комнатах квартир',
    body: [
      'Розетки в ванных квартир — только в зоне 3, через разделительный трансформатор или УЗО ≤ 30 мА.',
    ],
    tags: ['ванная', 'розетка', 'зона 3', 'узо', 'дифавтомат', 'разделительный трансформатор', 'влага', 'санузел'],
    usedIn: [{ label: 'Автомат и УЗО', to: '/calc/rcd' }],
  },
  {
    id: 'pue-7-1-72',
    docId: 'pue',
    point: 'п. 7.1.72',
    title: 'Когда УЗО обязательно',
    body: [
      'УЗО обязательно, если автомат не обеспечивает отключение за 0,4 с при 220 В — проверяется расчётом петли фаза-нуль.',
      'Если ток однофазного КЗ меньше верхней границы электромагнитного расцепителя, автомат не отключит КЗ вовремя — требуется УЗО, увеличение сечения или снижение номинала автомата.',
    ],
    tags: ['узо', 'дифавтомат', 'обязательно', 'петля фаза-нуль', '0,4', 'кз', 'отключение', 'утечка'],
    usedIn: [
      { label: 'Петля фаза-нуль', to: '/calc/phase-zero' },
      { label: 'Автомат и УЗО', to: '/calc/rcd' },
    ],
  },
  {
    id: 'pue-7-1-73',
    docId: 'pue',
    point: 'п. 7.1.73',
    title: 'Селективность УЗО',
    body: [
      `У вышестоящего УЗО уставка и время срабатывания — не менее чем в ${PUE_7_1_73_SELECTIVITY_FACTOR} раза больше, чем у нижестоящего.`,
      'Иначе при утечке отключится вводное УЗО и погаснет весь объект вместо одной группы.',
    ],
    tags: ['узо', 'дифавтомат', 'селективность', 'вводной', 'групповой', 'выбивает', 'уставка'],
    usedIn: [{ label: 'Селективность защит', to: '/calc/selectivity' }],
  },
  {
    id: 'pue-7-1-78',
    docId: 'pue',
    point: 'п. 7.1.78',
    title: 'Типы УЗО: AC и A',
    body: [
      'Тип AC — реагирует только на переменный ток утечки.',
      'Тип A — переменный + пульсирующий ток утечки; для стиральных машин, ПК, диммеров применяют тип A.',
    ],
    tags: ['узо', 'дифавтомат', 'тип ac', 'тип a', 'пульсирующий', 'стиральная машина', 'диммер', 'утечка'],
    usedIn: [{ label: 'Автомат и УЗО', to: '/calc/rcd' }],
  },
  {
    id: 'pue-7-1-79',
    docId: 'pue',
    point: 'п. 7.1.79',
    title: 'Розеточные группы — УЗО ≤ 30 мА',
    body: [
      'В групповых линиях, питающих розетки, применяют УЗО с номинальным отключающим дифференциальным током не более 30 мА.',
      `Ряд уставок I_Δn: ${RCD_RATINGS_MA.join(', ')} мА.`,
    ],
    tags: ['узо', 'дифавтомат', 'розетки', '30 ма', 'уставка', 'утечка', 'группа'],
    usedIn: [{ label: 'Автомат и УЗО', to: '/calc/rcd' }],
  },
  {
    id: 'pue-7-1-82',
    docId: 'pue',
    point: 'п. 7.1.82',
    title: 'Обязательное УЗО ≤ 30 мА',
    body: [
      'УЗО ≤ 30 мА обязательно для розеток вне помещений и в особо опасных помещениях / помещениях с повышенной опасностью (зона 3 ванных).',
    ],
    tags: ['узо', 'дифавтомат', 'обязательно', 'улица', 'особо опасное', 'ванная', 'зона 3', 'утечка'],
    usedIn: [{ label: 'Автомат и УЗО', to: '/calc/rcd' }],
  },
  {
    id: 'pue-7-1-83',
    docId: 'pue',
    point: 'п. 7.1.83',
    title: 'Суммарный ток утечки',
    body: [
      'Суммарная утечка сети и приёмников не должна превышать 1/3 номинального отключающего дифференциального тока УЗО I_Δn.',
      `Расчёт утечки: ${fmt(PUE_7_1_83_LEAKAGE.perAmpereMa)} мА на 1 А нагрузки + ${PUE_7_1_83_LEAKAGE.perMeterUa} мкА на 1 м фазного проводника.`,
    ],
    tags: ['узо', 'дифавтомат', 'утечка', 'расчёт утечки', 'ложные срабатывания', '1/3'],
    usedIn: [{ label: 'Автомат и УЗО', to: '/calc/rcd' }],
  },
  {
    id: 'pue-7-1-84',
    docId: 'pue',
    point: 'п. 7.1.84',
    title: 'Противопожарное УЗО на вводе',
    body: ['Противопожарное УЗО на вводе — с уставкой до 300 мА.'],
    tags: ['узо', 'дифавтомат', 'противопожарное', 'ввод', '300 ма', 'уставка'],
    usedIn: [
      { label: 'Автомат и УЗО', to: '/calc/rcd' },
      { label: 'Селективность защит', to: '/calc/selectivity' },
    ],
  },

  // ===== СП 256.1325800.2016 =====
  {
    id: 'sp-256-12-3',
    docId: 'sp-256',
    point: 'п. 12.3',
    title: 'Сечения групповых линий в жилых зданиях',
    body: [
      `В жилых зданиях сечение медных жил групповых линий — не менее ${fmt(SP_256_GROUP_LINES.minLightingMm2)} мм² (освещение); для розеточных линий рекомендуется ${fmt(SP_256_GROUP_LINES.recommendedSocketsMm2)} мм².`,
    ],
    tags: ['сечение', 'групповые линии', 'жилые здания', 'освещение', 'розетки', 'минимум', 'квартира'],
    usedIn: [
      { label: 'Шаблоны квартиры', to: '/calc/apartment' },
      { label: 'Сечение кабеля', to: '/calc/cable' },
    ],
  },
  {
    id: 'sp-256-10-2',
    docId: 'sp-256',
    point: 'п. 10.2',
    title: 'Норма падения напряжения групповых сетей',
    body: [
      'Пункт нормирует падение напряжения групповых сетей; конкретные пределы — по ГОСТ Р 50571.5.52-2011, приложение G (освещение 3 %, прочие приёмники 5 %).',
    ],
    tags: ['падение напряжения', 'групповые сети', 'норма', 'просадка'],
    usedIn: [{ label: 'Падение напряжения', to: '/calc/voltage-drop' }],
  },

  // ===== ГОСТ Р 50571.5.52-2011 =====
  {
    id: 'gost-50571-g',
    docId: 'gost-50571-5-52',
    point: 'прил. G, табл. G.52.1',
    title: 'Нормы падения напряжения',
    body: [
      'Максимальное падение напряжения в установке: тип A — питание от общей сети НН; тип B — собственный источник НН.',
      `При длине линии более ${LONG_LINE_ALLOWANCE.thresholdM} м допускается +${fmt(LONG_LINE_ALLOWANCE.perMeterPercent)} % на каждый метр свыше ${LONG_LINE_ALLOWANCE.thresholdM} м (не более +${fmt(LONG_LINE_ALLOWANCE.maxPercent)} %).`,
    ],
    tables: [
      {
        firstColumn: 'Тип питания',
        columns: ['Освещение', 'Прочие электроприёмники'],
        rows: [
          ['Тип A (общая сеть НН)', `${GOST_50571_5_52_VOLTAGE_DROP_LIMITS.typeA.lighting} %`, `${GOST_50571_5_52_VOLTAGE_DROP_LIMITS.typeA.other} %`],
          ['Тип B (собственный источник НН)', `${GOST_50571_5_52_VOLTAGE_DROP_LIMITS.typeB.lighting} %`, `${GOST_50571_5_52_VOLTAGE_DROP_LIMITS.typeB.other} %`],
        ],
      },
    ],
    tags: ['падение напряжения', 'просадка', 'освещение', '3 %', '5 %', 'длинная линия', 'дельта u'],
    usedIn: [{ label: 'Падение напряжения', to: '/calc/voltage-drop' }],
  },

  // ===== ГОСТ Р 50571.4.43-2012 =====
  {
    id: 'gost-50571-433-1',
    docId: 'gost-50571-4-43',
    point: 'п. 433.1',
    title: 'Координация автомата и кабеля',
    body: [
      'Условия защиты от сверхтока: I_B ≤ I_n ≤ I_Z и I_2 ≤ 1,45·I_Z, где I_B — расчётный ток нагрузки, I_n — номинал автомата, I_Z — длительно допустимый ток кабеля, I_2 — условный ток отключения.',
      'Согласуется с ПУЭ 3.1.4: автомат защищает кабель.',
    ],
    tags: ['координация', 'автомат', 'кабель', 'сверхток', 'перегрузка', 'ib', 'in', 'iz', 'защита'],
    usedIn: [
      { label: 'Автомат и УЗО', to: '/calc/breaker' },
      { label: 'Сечение кабеля', to: '/calc/cable' },
    ],
  },

  // ===== СП 52.13330.2016 =====
  {
    id: 'sp-52',
    docId: 'sp-52',
    point: 'документ',
    title: 'Естественное и искусственное освещение',
    body: [
      'Свод правил по естественному и искусственному освещению зданий и помещений. Действует с изменениями № 1 (2020) и № 2 (2022).',
      'Для электромонтажных расчётов освещения см. также норму падения напряжения для сетей освещения — ГОСТ Р 50571.5.52-2011, приложение G (3 %), и минимальное сечение линий освещения — СП 256.1325800.2016, п. 12.3 (1,5 мм²).',
    ],
    tags: ['освещение', 'свет', 'светильники', 'нормы освещённости'],
  },

  // ===== ГОСТ 32144-2013 =====
  {
    id: 'gost-32144',
    docId: 'gost-32144',
    point: 'документ',
    title: 'Отклонение напряжения (качество электроэнергии)',
    body: ['Нормы отклонения напряжения в электрической сети.'],
    facts: [
      `Нормально допустимое отклонение: ±${GOST_32144_VOLTAGE_DEVIATION.normal} %`,
      `Предельно допустимое отклонение: ±${GOST_32144_VOLTAGE_DEVIATION.extreme} %`,
    ],
    tags: ['напряжение', 'отклонение', 'качество электроэнергии', 'просадка', 'сеть', '220', '230'],
    usedIn: [{ label: 'Падение напряжения', to: '/calc/voltage-drop' }],
  },

  // ===== ГОСТ IEC 60898-1-2020 =====
  {
    id: 'gost-60898',
    docId: 'gost-60898',
    point: 'документ',
    title: 'Автоматические выключатели бытовые: номиналы и кривые',
    body: [
      `Ряд номинальных токов I_n модульных автоматов до 63 А: ${BREAKER_RATINGS_A.join(', ')} А.`,
      `Отключающая способность бытовых серий: ${BREAKER_BREAKING_CAPACITY_KA.map(fmt).join(' / ')} кА.`,
    ],
    tables: [
      {
        title: 'Характеристики мгновенного расцепления',
        firstColumn: 'Кривая',
        columns: ['Диапазон кратности к I_n'],
        rows: BREAKER_CURVES.map((c) => [c.curve, c.label]),
      },
    ],
    tags: ['автомат', 'выключатель', 'номинал', 'кривая b', 'кривая c', 'кривая d', 'расцепитель', 'ка', 'отключающая способность', '6–63'],
    usedIn: [
      { label: 'Автомат и УЗО', to: '/calc/breaker' },
      { label: 'Селективность защит', to: '/calc/selectivity' },
    ],
  },

  // ===== ГОСТ 22483-2012 =====
  {
    id: 'gost-22483',
    docId: 'gost-22483',
    point: 'документ',
    title: 'Жилы кабелей: сопротивление и контроль сечения',
    body: [
      'Погонное сопротивление жил R0 при 20 °C (класс 1–2) и номинальные диаметры монолитных медных жил для контроля штангенциркулем: S = π·d²/4.',
      `Занижение сечения > 10 % — предупреждение; > 20 % — опасно, кабель не соответствует ГОСТ 22483-2012 (контроль также по удельному сопротивлению).`,
      `В рабочем режиме сопротивление выше; для расчёта петли фаза-нуль применяют коэффициент ${fmt(PHASE_ZERO_HEATING_FACTOR)} к сопротивлению при 20 °C как запас на нагрев и переходные сопротивления (практика по ПУЭ 1.7.79).`,
    ],
    tables: [
      {
        title: 'Медные жилы (класс 1–2), R0 при 20 °C',
        firstColumn: 'Сечение, мм²',
        columns: ['R0, Ом/км'],
        rows: GOST_22483_COPPER_RESISTANCE.map((p) => [fmt(p.section), fmt(p.ohmPerKm)]),
      },
      {
        title: 'Алюминиевые жилы, R0 при 20 °C',
        firstColumn: 'Сечение, мм²',
        columns: ['R0, Ом/км'],
        rows: GOST_22483_ALUMINIUM_RESISTANCE.map((p) => [fmt(p.section), fmt(p.ohmPerKm)]),
      },
      {
        title: 'Номинальные диаметры монолитных медных жил (класс 1)',
        firstColumn: 'Сечение, мм²',
        columns: ['Диаметр, мм'],
        rows: NOMINAL_CORE_DIAMETERS_MM.map((p) => [fmt(p.section), fmt(p.diameterMm)]),
      },
    ],
    tags: ['сопротивление', 'жила', 'диаметр', 'штангенциркуль', 'занижение', 'сечение', 'медь', 'алюминий', 'ом/км', 'петля фаза-нуль', 'контроль кабеля'],
    usedIn: [
      { label: 'Сечение по диаметру', to: '/calc/diameter' },
      { label: 'Петля фаза-нуль', to: '/calc/phase-zero' },
    ],
  },
];

/** Карточки по документу (в порядке каталога). */
export function cardsByDoc(docId: string): NormCard[] {
  return NORM_CARDS.filter((c) => c.docId === docId);
}

/** Документ по id. */
export function docById(docId: string): NormDoc | undefined {
  return NORM_DOCS.find((d) => d.id === docId);
}

/**
 * Синонимы для поиска (norms.md §1: «узо/диф/утечка» и т.п.).
 * Ключ — токен запроса, значения — дополнительные токены для совпадения.
 */
const SEARCH_SYNONYMS: Record<string, string[]> = {
  узо: ['дифавтомат', 'диф', 'утечка', 'дифференциальн'],
  диф: ['узо', 'утечка', 'дифференциальн'],
  дифавтомат: ['узо', 'утечка', 'дифференциальн'],
  утечка: ['узо', 'дифавтомат', 'дифференциальн'],
  автомат: ['выключател', 'расцепител'],
  ванная: ['зона 3', 'санузел'],
  просадка: ['падение напряжения'],
  сечение: ['мм²', 'кабель'],
  занижение: ['диаметр', 'штангенциркуль'],
};

/** Нормализация текста для поиска: lowercase, запятые→точки в номерах пунктов. */
export function normalizeQuery(q: string): string {
  return q.toLowerCase().replace(/,/g, '.').replace(/\s+/g, ' ').trim();
}

/** Поисковый индекс карточки: весь текст + номер пункта + теги + документ. */
function cardHaystack(card: NormCard): string {
  const doc = docById(card.docId);
  return normalizeQuery(
    [
      card.point,
      card.title,
      ...(card.body ?? []),
      ...(card.facts ?? []),
      ...card.tags,
      doc ? `${doc.short} ${doc.title}` : '',
    ].join(' | '),
  );
}

const HAYSTACK_CACHE = new Map<string, string>();

function haystack(card: NormCard): string {
  let h = HAYSTACK_CACHE.get(card.id);
  if (!h) {
    h = cardHaystack(card);
    HAYSTACK_CACHE.set(card.id, h);
  }
  return h;
}

/**
 * Мгновенный поиск по справочнику.
 * Совпадение: префикс номера пункта («7.1.79», «1.3») ИЛИ все токены запроса
 * (с учётом синонимов) встречаются в тексте карточки.
 */
export function searchNorms(query: string): NormCard[] {
  const q = normalizeQuery(query);
  if (!q) return NORM_CARDS;

  // Режим номера пункта: цифры и точки (возможно с префиксом «п.», «табл.»)
  const pointQuery = q.replace(/^(п\.?|пункт|табл\.?|таблица)\s*/, '');
  const isPointLike = /^[\d.]+$/.test(pointQuery) && /\d/.test(pointQuery);
  if (isPointLike) {
    return NORM_CARDS.filter((c) => c.point.replace(/^табл\.?\s*|^п\.?\s*/, '').startsWith(pointQuery));
  }

  const tokens = q.split(' ').filter(Boolean);
  return NORM_CARDS.filter((card) => {
    const h = haystack(card);
    return tokens.every((t) => {
      if (h.includes(t)) return true;
      // Лёгкий «стемминг»: для длинных слов без цифр проверяем основу (ванной → ванн ⊂ ванных)
      const hasDigits = /\d/.test(t);
      if (!hasDigits && t.length >= 5 && h.includes(t.slice(0, -2))) return true;
      const syns = SEARCH_SYNONYMS[t];
      return syns ? syns.some((s) => h.includes(s)) : false;
    });
  });
}
