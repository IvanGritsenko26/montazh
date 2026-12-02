/**
 * Общие типы и утилиты расчётного ядра СП52.
 * UI-независимые чистые функции; шаги решения совместимы с SolutionSteps.
 */

/** Шаг пошагового решения (совместим с пропсом SolutionStep компонента SolutionSteps). */
export interface EngineStep {
  /** Заголовок шага */
  title: string;
  /** Формула */
  formula?: string;
  /** Подстановка чисел пользователя */
  substitution?: string;
  /** Чип нормы шага */
  norm?: { label: string; anchor: string };
}

/** Статус результата (совпадает с ResultStatus карточки ResultCard). */
export type EngineStatus = 'ok' | 'warning' | 'danger';

/** √3 — для трёхфазных формул. */
export const SQRT3 = Math.sqrt(3);

/**
 * Форматирование числа по русской типографике: десятичная запятая.
 * fmt(23.9234, 2) → «23,92».
 */
export function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(digits).replace('.', ',');
}

/**
 * Форматирование сечения: 2.5 → «2,5 мм²».
 */
export function fmtSection(mm2: number): string {
  return `${String(mm2).replace('.', ',')} мм²`;
}

/**
 * Форматирование коэффициента с двумя знаками: 1 → «1,00».
 */
export function fmtK(k: number): string {
  return fmt(k, 2);
}
