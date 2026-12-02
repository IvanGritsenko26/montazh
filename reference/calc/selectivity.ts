/**
 * Селективность защит: проверка цепочки «вводной → групповой».
 *
 * Проверки (info.md §7, §8):
 *  1. Номинал вводного автомата > номинала группового; полная селективность
 *     по перегрузке — при разнице не менее 2 ступеней ряда (1 ступень — предупреждение).
 *  2. Зоны мгновенного расцепления (ГОСТ IEC 60898-1-2020: B 3…5·In, C 5…10·In, D 10…20·In):
 *     нижняя граница зоны вводного > верхней границы зоны группового — зоны не перекрываются.
 *     При перекрытии — селективность по КЗ частичная, оба аппарата могут сработать.
 *  3. УЗО по ПУЭ 7.1.73: уставка и время срабатывания вышестоящего ≥ 3× нижестоящего
 *     (300 мА селективное тип S → 30 мА — норма; 30 → 30 мА — нарушение).
 */
import {
  BREAKER_CURVES,
  BREAKER_RATINGS_A,
  PUE_7_1_73_SELECTIVITY_FACTOR,
  RCD_RATINGS_MA,
  type BreakerCurve,
} from '@/data/norms';
import { fmt } from '@/lib/calc/format';

export type CurveLetter = BreakerCurve['curve'];

/** Автоматический выключатель. */
export interface BreakerDevice {
  kind: 'breaker';
  ratingA: number;
  curve: CurveLetter;
}

/** УЗО / дифференциальный выключатель. */
export interface RcdDevice {
  kind: 'rcd';
  /** Уставка дифференциального тока I_Δn, мА */
  settingMa: number;
  /** Селективное исполнение (тип S) с выдержкой времени */
  selectiveS: boolean;
}

export type ProtectionDevice = BreakerDevice | RcdDevice;

export interface SelectivityInput {
  /** Вышестоящий (вводной) аппарат */
  upstream: ProtectionDevice;
  /** Нижестоящий (групповой) аппарат */
  downstream: ProtectionDevice;
  /** Ток КЗ в точке установки группового аппарата, А (необязательно) */
  ikzA?: number;
}

export type CheckStatus = 'ok' | 'warning' | 'danger';

export interface SelectivityCheck {
  id: 'rating' | 'em-zone' | 'ikz' | 'rcd' | 'mixed';
  title: string;
  status: CheckStatus;
  text: string;
}

/** Зона мгновенного расцепления автомата, А. */
export interface TripZone {
  minA: number;
  maxA: number;
  label: string;
}

/** Подсказка-исправление (тап по чипу применяет вариант в форме). */
export interface SelectivitySuggestion {
  title: string;
  upstream?: ProtectionDevice;
  downstream?: ProtectionDevice;
}

export interface SelectivityResult {
  status: CheckStatus;
  verdict: string;
  checks: SelectivityCheck[];
  /** Зоны мгновенного расцепления (только для пары автоматов) */
  zones?: { upstream: TripZone; downstream: TripZone; overlap: boolean };
  /** Ступеней ряда между номиналами (только для пары автоматов) */
  ratingSteps?: number;
  suggestions: SelectivitySuggestion[];
}

/** Зона мгновенного расцепления автомата по кривой (ГОСТ IEC 60898-1-2020). */
export function tripZone(breaker: BreakerDevice): TripZone {
  const def = BREAKER_CURVES.find((c) => c.curve === breaker.curve);
  if (!def) throw new Error(`Неизвестная кривая: ${breaker.curve}`);
  const minA = def.minMultiple * breaker.ratingA;
  const maxA = def.maxMultiple * breaker.ratingA;
  return {
    minA,
    maxA,
    label: `${breaker.curve}${breaker.ratingA}: ${fmt(minA, 0)}…${fmt(maxA, 0)} А`,
  };
}

/** Короткое имя аппарата для текстов. */
export function deviceName(device: ProtectionDevice): string {
  return device.kind === 'breaker'
    ? `${device.curve}${device.ratingA}`
    : `УЗО ${device.settingMa} мА${device.selectiveS ? ' (тип S)' : ''}`;
}

const WORST: Record<CheckStatus, number> = { ok: 0, warning: 1, danger: 2 };

function worstOf(checks: SelectivityCheck[]): CheckStatus {
  return checks.reduce<CheckStatus>(
    (acc, c) => (WORST[c.status] > WORST[acc] ? c.status : acc),
    'ok',
  );
}

/** Главная проверка селективности цепочки «вводной → групповой». */
export function calcSelectivity(input: SelectivityInput): SelectivityResult {
  const { upstream, downstream, ikzA } = input;

  if (upstream.kind === 'breaker' && downstream.kind === 'breaker') {
    return checkBreakerPair(upstream, downstream, ikzA);
  }
  if (upstream.kind === 'rcd' && downstream.kind === 'rcd') {
    return checkRcdPair(upstream, downstream);
  }
  // Разнотипная пара: конкуренции по срабатыванию нет
  const check: SelectivityCheck = {
    id: 'mixed',
    title: 'Аппараты разных типов',
    status: 'ok',
    text: 'Автомат и УЗО защищают от разных видов повреждений (сверхток и утечка) — конкуренции по срабатыванию между ними нет.',
  };
  return {
    status: 'ok',
    verdict: 'Конкуренции по срабатыванию нет',
    checks: [check],
    suggestions: [],
  };
}

/** Пара «автомат → автомат»: ступень номиналов + зоны мгновенного расцепления. */
function checkBreakerPair(
  upstream: BreakerDevice,
  downstream: BreakerDevice,
  ikzA?: number,
): SelectivityResult {
  const checks: SelectivityCheck[] = [];
  const suggestions: SelectivitySuggestion[] = [];

  const upIdx = BREAKER_RATINGS_A.indexOf(
    upstream.ratingA as (typeof BREAKER_RATINGS_A)[number],
  );
  const downIdx = BREAKER_RATINGS_A.indexOf(
    downstream.ratingA as (typeof BREAKER_RATINGS_A)[number],
  );
  const steps = upIdx >= 0 && downIdx >= 0 ? upIdx - downIdx : undefined;

  // --- Проверка 1: ступень номиналов ---
  if (upstream.ratingA <= downstream.ratingA) {
    checks.push({
      id: 'rating',
      title: 'Ступень номиналов',
      status: 'danger',
      text: `Номинал вводного (${upstream.ratingA} А) не больше группового (${downstream.ratingA} А): при перегрузке может отключиться вводной и обесточить весь щит.`,
    });
  } else if (steps !== undefined && steps < 2) {
    checks.push({
      id: 'rating',
      title: 'Ступень номиналов',
      status: 'warning',
      text: `Между номиналами одна ступень ряда (${upstream.ratingA} А → ${downstream.ratingA} А). Для полной селективности по перегрузке рекомендуется не менее 2 ступеней.`,
    });
  } else {
    checks.push({
      id: 'rating',
      title: 'Ступень номиналов',
      status: 'ok',
      text: `${upstream.ratingA} А → ${downstream.ratingA} А: ${steps ?? '≥2'} ступени ряда — по перегрузке вводной сработает позже группового.`,
    });
  }

  // --- Проверка 2: зоны мгновенного расцепления ---
  const upZone = tripZone(upstream);
  const downZone = tripZone(downstream);
  const overlap = upZone.minA <= downZone.maxA;

  checks.push({
    id: 'em-zone',
    title: 'Зоны мгновенного расцепления',
    status: overlap ? 'warning' : 'ok',
    text: overlap
      ? `Зоны перекрываются (${downZone.label} и ${upZone.label}): селективность по КЗ частичная — при большом токе КЗ могут сработать оба аппарата.`
      : `Нижняя граница вводного (${fmt(upZone.minA, 0)} А) выше верхней границы группового (${fmt(downZone.maxA, 0)} А): зоны не перекрываются — по КЗ сработает только групповой.`,
  });

  // --- Проверка 3: конкретный ток КЗ (если задан) ---
  // Практическая модель: мгновенное расцепление гарантировано выше верхней
  // границы зоны; ниже неё аппарат мгновенно не отключается.
  if (ikzA !== undefined && ikzA > 0) {
    const downInstant = ikzA >= downZone.maxA;
    const upInstant = ikzA >= upZone.maxA;

    if (upInstant && downInstant) {
      checks.push({
        id: 'ikz',
        title: `Проверка при I_кз = ${fmt(ikzA, 0)} А`,
        status: 'danger',
        text: `Оба автомата в зоне мгновенного расцепления (${fmt(downZone.maxA, 0)} А и ${fmt(upZone.maxA, 0)} А < ${fmt(ikzA, 0)} А): выбьет оба или случайный — обесточится весь щит.`,
      });
    } else if (downInstant) {
      checks.push({
        id: 'ikz',
        title: `Проверка при I_кз = ${fmt(ikzA, 0)} А`,
        status: 'ok',
        text: `${fmt(ikzA, 0)} А ≥ ${fmt(downZone.maxA, 0)} А и < ${fmt(upZone.maxA, 0)} А: групповой расцепится мгновенно (< 0,1 с), вводной — нет.`,
      });
    } else {
      checks.push({
        id: 'ikz',
        title: `Проверка при I_кз = ${fmt(ikzA, 0)} А`,
        status: 'warning',
        text: `Ток КЗ ниже зон мгновенного расцепления обоих автоматов: отключение возможно только тепловым расцепителем — проверьте петлю фаза-нуль.`,
      });
    }
  }

  // --- Предложения-исправления ---
  if (overlap || upstream.ratingA <= downstream.ratingA) {
    // Повысить вводной: та же кривая, ближайший номинал без перекрытия зон
    for (const rating of BREAKER_RATINGS_A) {
      const candidate: BreakerDevice = { kind: 'breaker', ratingA: rating, curve: upstream.curve };
      if (rating <= downstream.ratingA) continue;
      if (tripZone(candidate).minA > downZone.maxA) {
        suggestions.push({
          title: `Повысить вводной до ${candidate.curve}${candidate.ratingA}`,
          upstream: candidate,
        });
        break;
      }
    }
    // Понизить групповой: кривая B и/или меньший номинал без перекрытия
    const downCurves: CurveLetter[] = downstream.curve === 'B' ? ['B'] : ['B', downstream.curve];
    outer: for (const c of downCurves) {
      for (let i = BREAKER_RATINGS_A.length - 1; i >= 0; i--) {
        const rating = BREAKER_RATINGS_A[i];
        if (rating >= downstream.ratingA) continue;
        const candidate: BreakerDevice = { kind: 'breaker', ratingA: rating, curve: c };
        if (tripZone(candidate).maxA < upZone.minA) {
          suggestions.push({
            title: `Понизить групповой до ${candidate.curve}${candidate.ratingA}`,
            downstream: candidate,
          });
          break outer;
        }
      }
    }
    suggestions.push({ title: 'Вводной — только как рубильник (без защитной функции)' });
  }

  const status = worstOf(checks);
  const verdict =
    status === 'ok'
      ? 'Селективность по КЗ обеспечена'
      : status === 'warning'
        ? 'Селективность частичная'
        : 'Полной селективности нет';

  return {
    status,
    verdict,
    checks,
    zones: { upstream: upZone, downstream: downZone, overlap },
    ratingSteps: steps,
    suggestions,
  };
}

/** Пара «УЗО → УЗО»: ПУЭ 7.1.73 — уставка и время вышестоящего ≥ 3× нижестоящего. */
function checkRcdPair(upstream: RcdDevice, downstream: RcdDevice): SelectivityResult {
  const requiredMa = downstream.settingMa * PUE_7_1_73_SELECTIVITY_FACTOR;
  const ratingOk = upstream.settingMa >= requiredMa;
  const suggestions: SelectivitySuggestion[] = [];

  let status: CheckStatus;
  let text: string;
  if (!ratingOk) {
    status = 'danger';
    text = `Уставка вводного УЗО (${upstream.settingMa} мА) меньше требуемых ≥ 3×${downstream.settingMa} = ${requiredMa} мА: при утечке сработают оба УЗО — обесточится весь щит (ПУЭ 7.1.73).`;
    // Рекомендуем ближайшую стандартную уставку из ряда (10/30/100/300/500), а не расчётные 90 мА
    const suggestedMa = RCD_RATINGS_MA.find((r) => r >= requiredMa) ?? requiredMa;
    suggestions.push({
      title: `Вводное УЗО — ${suggestedMa} мА селективное (тип S)`,
      upstream: { kind: 'rcd', settingMa: suggestedMa, selectiveS: true },
    });
  } else if (!upstream.selectiveS) {
    status = 'warning';
    text = `Уставки разнесены (${upstream.settingMa} мА ≥ 3×${downstream.settingMa} = ${requiredMa} мА), но без выдержки времени (тип S) селективность по времени не гарантирована — оба УЗО могут сработать одновременно.`;
    suggestions.push({
      title: 'Вводное УЗО — селективное исполнение (тип S)',
      upstream: { ...upstream, selectiveS: true },
    });
  } else {
    status = 'ok';
    text = `${upstream.settingMa} мА (тип S) ≥ 3×${downstream.settingMa} = ${requiredMa} мА: уставка и время срабатывания разнесены не менее чем в 3 раза (ПУЭ 7.1.73).`;
  }

  const checks: SelectivityCheck[] = [
    { id: 'rcd', title: 'Селективность УЗО (ПУЭ 7.1.73)', status, text },
  ];

  const finalStatus = worstOf(checks);
  return {
    status: finalStatus,
    verdict:
      finalStatus === 'ok'
        ? 'Селективность УЗО обеспечена'
        : finalStatus === 'warning'
          ? 'Селективность УЗО неполная'
          : 'Селективность УЗО не обеспечена',
    checks,
    suggestions,
  };
}
