/**
 * Стартовые расценки работ (ориентир для региона «Центр», ₽ без материалов).
 * Это не нормы, а средние цены частных электриков на 12.2026: пользователь
 * выбирает регион и правит любую строку под себя (estimate.price_book).
 */
export const PRICE_BOOK_DATE = '12.2026';

export type WallType = 'concrete' | 'brick' | 'gasblock' | 'drywall' | 'wood' | 'sip';
export const WALL_TYPES: { id: WallType; label: string }[] = [
  { id: 'concrete', label: 'Бетон' },
  { id: 'brick', label: 'Кирпич' },
  { id: 'gasblock', label: 'Газоблок' },
  { id: 'drywall', label: 'Гипсокартон' },
  { id: 'wood', label: 'Дерево (каркас/брус)' },
  { id: 'sip', label: 'СИП-панель' },
];

export interface Region { id: string; label: string; k: number }
export const REGIONS: Region[] = [
  { id: 'msk', label: 'Москва и МО', k: 1.3 },
  { id: 'spb', label: 'Санкт-Петербург', k: 1.2 },
  { id: 'center', label: 'Центр', k: 1 },
  { id: 'south', label: 'Юг', k: 0.9 },
  { id: 'volga', label: 'Поволжье', k: 0.85 },
  { id: 'ural', label: 'Урал', k: 0.9 },
  { id: 'siberia', label: 'Сибирь', k: 0.9 },
  { id: 'fareast', label: 'Дальний Восток', k: 1.1 },
];

export interface WorkRate {
  id: string;
  group: string;
  name: string;
  unit: string;
  /** Цена для региона «Центр», ₽ */
  price: number;
}

const wallRates = (prefix: string, group: string, name: string, unit: string, prices: Partial<Record<WallType, number>>): WorkRate[] =>
  WALL_TYPES.filter((w) => prices[w.id] !== undefined).map((w) => ({
    id: `${prefix}-${w.id}`, group, name: `${name}, ${w.label.toLowerCase()}`, unit, price: prices[w.id]!,
  }));

export const WORK_RATES: WorkRate[] = [
  ...wallRates('chase', 'Штробление', 'Штробление', 'м', { concrete: 600, brick: 350, gasblock: 200, drywall: 0, wood: 0, sip: 0 }).filter((r) => r.price > 0),
  { id: 'wire-hidden', group: 'Прокладка', name: 'Монтаж скрытой проводки (в штробе, под штукатурку)', unit: 'м', price: 90 },
  { id: 'wire-open', group: 'Прокладка', name: 'Монтаж открытой проводки на скобах', unit: 'м', price: 120 },
  { id: 'wire-tube', group: 'Прокладка', name: 'Монтаж в гофре, трубе или кабель-канале', unit: 'м', price: 150 },
  { id: 'wire-wood', group: 'Прокладка', name: 'Монтаж по деревянным конструкциям в металлорукаве/трубе', unit: 'м', price: 250 },
  { id: 'wire-drywall', group: 'Прокладка', name: 'Протяжка кабеля в гипсокартоне', unit: 'м', price: 110 },
  { id: 'demount-hidden', group: 'Демонтаж', name: 'Демонтаж скрытой проводки', unit: 'м', price: 60 },
  { id: 'demount-point', group: 'Демонтаж', name: 'Демонтаж розетки/выключателя', unit: 'шт', price: 100 },
  ...wallRates('box', 'Подрозетники и коробки', 'Установка подрозетника', 'шт', { concrete: 450, brick: 350, gasblock: 250, drywall: 200, wood: 400, sip: 300 }),
  ...wallRates('jbox', 'Подрозетники и коробки', 'Установка распаечной коробки', 'шт', { concrete: 600, brick: 500, gasblock: 350, drywall: 300, wood: 450, sip: 400 }),
  { id: 'socket', group: 'Установка', name: 'Установка розетки', unit: 'шт', price: 250 },
  { id: 'socket-power', group: 'Установка', name: 'Установка силовой розетки (плита)', unit: 'шт', price: 500 },
  { id: 'switch', group: 'Установка', name: 'Установка выключателя', unit: 'шт', price: 250 },
  { id: 'switch-pass', group: 'Установка', name: 'Установка проходного выключателя', unit: 'шт', price: 400 },
  { id: 'switch-cross', group: 'Установка', name: 'Установка перекрёстного выключателя', unit: 'шт', price: 450 },
  { id: 'dimmer', group: 'Установка', name: 'Установка диммера', unit: 'шт', price: 450 },
  { id: 'lamp', group: 'Установка', name: 'Установка светильника/люстры', unit: 'шт', price: 600 },
  { id: 'appliance', group: 'Установка', name: 'Подключение прибора (варочная, духовка, бойлер)', unit: 'шт', price: 1200 },
  { id: 'board-module', group: 'Щит', name: 'Сборка и подключение щита', unit: 'модуль', price: 600 },
  { id: 'board-box', group: 'Щит', name: 'Установка бокса щита', unit: 'шт', price: 2500 },
  { id: 'line-connect', group: 'Щит', name: 'Расключение линии в щите', unit: 'линия', price: 300 },
  { id: 'test-line', group: 'Проверка', name: 'Прозвонка и замер сопротивления изоляции', unit: 'линия', price: 200 },
  { id: 'test-rcd', group: 'Проверка', name: 'Проверка УЗО на срабатывание', unit: 'шт', price: 300 },
  { id: 'conn-twist', group: 'Соединения', name: 'Соединение: скрутка + СИЗ', unit: 'шт', price: 30 },
  { id: 'conn-solder', group: 'Соединения', name: 'Соединение: пайка', unit: 'шт', price: 80 },
  { id: 'conn-weld', group: 'Соединения', name: 'Соединение: сварка', unit: 'шт', price: 100 },
  { id: 'conn-wago', group: 'Соединения', name: 'Соединение: клеммы Wago', unit: 'шт', price: 60 },
  { id: 'conn-sleeve', group: 'Соединения', name: 'Соединение: гильзы (опрессовка)', unit: 'шт', price: 50 },
];

export interface Surcharge { id: string; label: string; percent: number }
export const SURCHARGES: Surcharge[] = [
  { id: 'height', label: 'Высотные работы (леса, вышка)', percent: 20 },
  { id: 'underfloor', label: 'Подполье, чердак', percent: 30 },
  { id: 'cramped', label: 'Стеснённые условия', percent: 15 },
  { id: 'urgent', label: 'Срочность', percent: 30 },
];

export interface MaterialPreset { id: string; name: string; unit: string; price: number }
export const MATERIAL_PRESETS: MaterialPreset[] = [
  { id: 'corr-16', name: 'Гофра ПВХ 16 мм', unit: 'м', price: 12 },
  { id: 'corr-20', name: 'Гофра ПВХ 20 мм', unit: 'м', price: 15 },
  { id: 'channel', name: 'Кабель-канал 25×16', unit: 'м', price: 60 },
  { id: 'box', name: 'Подрозетник', unit: 'шт', price: 15 },
  { id: 'jbox', name: 'Распаечная коробка', unit: 'шт', price: 60 },
  { id: 'socket', name: 'Розетка с заземлением', unit: 'шт', price: 250 },
  { id: 'switch', name: 'Выключатель', unit: 'шт', price: 220 },
  { id: 'wago', name: 'Клемма Wago 221', unit: 'шт', price: 30 },
  { id: 'clips', name: 'Крепёж (клипсы, дюбель-хомуты)', unit: 'уп', price: 250 },
  { id: 'tape', name: 'Изолента', unit: 'шт', price: 50 },
];

/** Цена работы с учётом региона и правок пользователя, округление до 10 ₽. */
export function ratePrice(rate: WorkRate, regionK: number, overrides: Record<string, number>): number {
  const own = overrides[rate.id];
  if (own !== undefined) return own;
  return Math.round((rate.price * regionK) / 10) * 10;
}
