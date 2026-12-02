/**
 * Подтверждённые показатели СП 52.13330.2016 «Естественное и искусственное освещение».
 * Источник: актуализированный текст с изменениями, приложение Л и таблица 4.3.
 * https://base.garant.ru/71692340/
 * https://base.garant.ru/71692340/b89690251be5277812a78962f6302560/
 *
 * В этом модуле только общая искусственная освещённость. КЕО, UGR и коэффициент
 * пульсации — отдельные показатели и в расчёт средней освещённости не подставляются.
 */

export const SP52_SOURCE_URL = 'https://base.garant.ru/71692340/';
export const SP52_APPENDIX_L_URL = 'https://base.garant.ru/71692340/b89690251be5277812a78962f6302560/';

export interface LightingRoomNorm {
  id: string;
  name: string;
  category: 'Квартира' | 'Общественные помещения';
  /** Норма общей искусственной освещённости, лк. */
  targetLux: number;
  /** Плоскость нормирования дословно по таблице Л.1. */
  plane: string;
  /** Номер строки таблицы Л.1. */
  tableRow: number;
}

export const LIGHTING_ROOM_NORMS: readonly LightingRoomNorm[] = [
  {
    id: 'living',
    name: 'Жилая комната',
    category: 'Квартира',
    targetLux: 150,
    plane: 'Г-0,0 — на полу',
    tableRow: 187,
  },
  {
    id: 'kitchen',
    name: 'Кухня',
    category: 'Квартира',
    targetLux: 150,
    plane: 'Г-0,0 — на полу',
    tableRow: 188,
  },
  {
    id: 'bathroom-corridor',
    name: 'Коридор, ванная, уборная',
    category: 'Квартира',
    targetLux: 50,
    plane: 'Г-0,0 — на полу',
    tableRow: 189,
  },
  {
    id: 'office',
    name: 'Кабинет, рабочая комната, офис',
    category: 'Общественные помещения',
    targetLux: 300,
    plane: 'Г-0,8',
    tableRow: 1,
  },
  {
    id: 'classroom',
    name: 'Класс, аудитория, учебный кабинет',
    category: 'Общественные помещения',
    targetLux: 400,
    plane: 'Г-0,8 — на рабочих столах и партах',
    tableRow: 25,
  },
  {
    id: 'residential-corridor',
    name: 'Поэтажный коридор, лифтовой холл жилого дома',
    category: 'Общественные помещения',
    targetLux: 20,
    plane: 'Г-0,0 — на полу',
    tableRow: 190,
  },
] as const;

export const DEFAULT_LIGHTING_ROOM_ID = 'living';

export function getLightingRoomNorm(id: string): LightingRoomNorm | undefined {
  return LIGHTING_ROOM_NORMS.find((room) => room.id === id);
}

/**
 * Таблица 4.3, п. 3б: общественные и жилые здания, нормальные условия среды,
 * эксплуатационная группа светильников 1–4, две чистки светильников в год.
 * Значение редактируется: для другой группы, среды и режима чистки нужен свой MF.
 */
export const LIGHTING_MF_NORMAL_ENVIRONMENT = 0.71;
