/**
 * Марки кабеля для «готового решения» (ГОСТ 31996-2012, кабели силовые с
 * пластмассовой изоляцией на 0,66/1 кВ). Жильность: 1ф — L + N + PE (3 жилы),
 * 3ф — L1 L2 L3 + N + PE (5 жил), трёх- и пятипроводные групповые линии (ПУЭ 7.1.36).
 */
export interface CableBrand {
  id: string;
  /** Марка, как пишется в спецификации */
  brand: string;
  /** Где применяется */
  use: string;
  /** Источник */
  source: string;
}

export const CABLE_BRANDS: CableBrand[] = [
  {
    id: 'vvgng-ls',
    brand: 'ВВГнг(А)-LS',
    use: 'Внутренняя проводка жилых и общественных зданий (пониженное дымо- и газовыделение)',
    source: 'ГОСТ 31996-2012; ГОСТ 31565-2012 (класс пожарной опасности)',
  },
  {
    id: 'avvgng-ls',
    brand: 'АВВГнг(А)-LS',
    use: 'То же с алюминиевыми жилами (в квартирах — только от 16 мм², ПУЭ 7.1.34)',
    source: 'ГОСТ 31996-2012',
  },
];

/** Число жил по числу фаз: 1ф → 3 (L, N, PE), 3ф → 5 (L1–L3, N, PE). */
export function coresForPhases(phases: 1 | 3): 3 | 5 {
  return phases === 1 ? 3 : 5;
}

/** Строка марки: «ВВГнг(А)-LS 3×2,5». */
export function cableBrandLabel(material: 'cu' | 'al', phases: 1 | 3, sectionMm2: number): string {
  const brand = material === 'cu' ? CABLE_BRANDS[0]!.brand : CABLE_BRANDS[1]!.brand;
  const s = String(sectionMm2).replace('.', ',');
  return `${brand} ${coresForPhases(phases)}×${s}`;
}
