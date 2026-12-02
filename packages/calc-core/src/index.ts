/** Публичный API расчётного ядра «Монтаж». Логика перенесена 1:1 из reference/calc. */
export * from './common';
export * from './format';
export * from './cable';
export * from './breaker';
export * from './voltageDrop';
export * from './selectivity';
export * from './phaseZero';
export * from './diameter';
export * from './lighting';
export * from './panel';
export * from './board';
export * from './load';

// Имена, которые совпадают в нескольких модулях эталона. Явный реэкспорт снимает
// неоднозначность; варианты из других модулей доступны под псевдонимами.
export { fmt } from './common';
export { fmt as fmtTrim } from './format';
export type { ConductorMaterial } from './cable';
export type { ConductorMaterial as PhaseZeroMaterial, CurveLetter as PhaseZeroCurve } from './phaseZero';
export type { CurveLetter } from './selectivity';
