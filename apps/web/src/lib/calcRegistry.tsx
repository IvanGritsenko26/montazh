import type { ComponentType } from 'react';
import {
  ApartmentCalc, BreakerCalc, CableCalc, DiameterCalc, LightingCalc, PanelCalc,
  PhaseZeroCalc, SelectivityCalc, VoltageDropCalc, type CalcProps,
} from '@/screens/calc/calcs';
import { LoadCalc } from '@/screens/calc/LoadCalc';
import { ApplianceCalc } from '@/screens/calc/ApplianceCalc';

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
