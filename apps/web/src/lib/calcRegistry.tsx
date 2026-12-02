import { lazy, type ComponentType } from 'react';
import type { CalcProps } from '@/screens/calc/calcs';

// Экраны калькуляторов грузятся отдельными чанками (SW прекэширует все — офлайн работает).
const fromCalcs = (name: keyof typeof import('@/screens/calc/calcs')) =>
  lazy(() => import('@/screens/calc/calcs').then((m) => ({ default: m[name] as ComponentType<CalcProps> })));
const CableCalc = fromCalcs('CableCalc');
const BreakerCalc = fromCalcs('BreakerCalc');
const VoltageDropCalc = fromCalcs('VoltageDropCalc');
const DiameterCalc = fromCalcs('DiameterCalc');
const SelectivityCalc = fromCalcs('SelectivityCalc');
const PhaseZeroCalc = fromCalcs('PhaseZeroCalc');
const PanelCalc = fromCalcs('PanelCalc');
const LightingCalc = fromCalcs('LightingCalc');
const ApartmentCalc = fromCalcs('ApartmentCalc');
const LoadCalc = lazy(() => import('@/screens/calc/LoadCalc').then((m) => ({ default: m.LoadCalc })));
const ApplianceCalc = lazy(() => import('@/screens/calc/ApplianceCalc').then((m) => ({ default: m.ApplianceCalc })));

export interface CalcEntry {
  id: string;
  title: string;
  hint: string;
  group: 'Кабель' | 'Защита' | 'Нагрузка' | 'Свет' | 'Шаблоны';
  Component: ComponentType<CalcProps>;
}

export const CALCS: CalcEntry[] = [
  { id: 'cable', title: 'Сечение кабеля', hint: 'по току, ПУЭ табл. 1.3.4–1.3.7', group: 'Кабель', Component: CableCalc },
  { id: 'voltage-drop', title: 'Падение напряжения', hint: 'ΔU, лимит 3/5 %', group: 'Кабель', Component: VoltageDropCalc },
  { id: 'diameter', title: 'Сечение по диаметру', hint: 'проверка занижения', group: 'Кабель', Component: DiameterCalc },
  { id: 'appliance', title: 'Прибор → решение', hint: 'кабель, автомат, УЗО одним экраном', group: 'Защита', Component: ApplianceCalc },
  { id: 'breaker', title: 'Автомат и УЗО', hint: 'номинал, кривая, уставка', group: 'Защита', Component: BreakerCalc },
  { id: 'selectivity', title: 'Селективность', hint: 'вводной и групповые', group: 'Защита', Component: SelectivityCalc },
  { id: 'phase-zero', title: 'Петля фаза-нуль', hint: 'I_кз, отключение за 0,4 с', group: 'Защита', Component: PhaseZeroCalc },
  { id: 'load', title: 'Нагрузка линии', hint: 'список приборов → кабель', group: 'Нагрузка', Component: LoadCalc },
  { id: 'panel', title: 'Фазы щита', hint: 'перекос L1/L2/L3', group: 'Нагрузка', Component: PanelCalc },
  { id: 'lighting', title: 'Освещённость', hint: 'СП 52.13330, число светильников', group: 'Свет', Component: LightingCalc },
  { id: 'apartment', title: 'Шаблоны квартиры', hint: 'типовые группы', group: 'Шаблоны', Component: ApartmentCalc },
];

/** Псевдонимы адресов из справочника (usedIn): /calc/rcd → экран автомата и УЗО. */
const ALIASES: Record<string, string> = { rcd: 'breaker' };

export function findCalc(id: string | undefined): CalcEntry | undefined {
  if (!id) return undefined;
  const key = ALIASES[id] ?? id;
  return CALCS.find((c) => c.id === key);
}
