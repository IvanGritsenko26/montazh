/**
 * Форматирование чисел для русской типографики (десятичная запятая).
 * Используется движками и страницами калькуляторов.
 */

/** Число → строка с запятой-разделителем, без висячих нулей. */
export function fmt(n: number, digits = 1): string {
  const fixed = n.toFixed(digits);
  const trimmed = fixed.replace(/\.?0+$/, '');
  return trimmed.replace('.', ',');
}

/** Число → строка с фиксированным числом знаков (нули сохраняются). */
export function fmtFixed(n: number, digits = 2): string {
  return n.toFixed(digits).replace('.', ',');
}
