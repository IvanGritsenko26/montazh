/**
 * Предварительный светотехнический расчёт средней освещённости.
 * Нормы — src/data/norms/lighting.ts. Лендинг и приложение используют только это ядро.
 *
 * Метод не является точечным расчётом и не проверяет равномерность, UGR,
 * коэффициент пульсации и КЕО. Коэффициент использования η задаёт пользователь
 * по светотехническим данным выбранных светильников и помещения.
 */
import { getLightingRoomNorm } from '@montazh/norms-data/lighting';
import { fmt, fmtK, type EngineStatus, type EngineStep } from './common';

export interface LightingInput {
  areaM2: number;
  targetLux: number;
  lumensPerFixture: number;
  /** Доля светового потока светильников, доходящая до расчётной плоскости. */
  utilization: number;
  /** Коэффициент эксплуатации MF, не коэффициент запаса Kз. */
  maintenanceFactor: number;
  /** Число уже установленных светильников; если задано — выполняется проверка. */
  installedFixtures?: number;
  /** Комната из подтверждённой таблицы Л.1; для пользовательской нормы не указывается. */
  roomId?: string;
}

export interface LightingResult {
  areaM2: number;
  targetLux: number;
  lumensPerFixture: number;
  utilization: number;
  maintenanceFactor: number;
  requiredInitialFluxLm: number;
  requiredFixturesExact: number;
  requiredFixtures: number;
  averageLuxWithRequired: number;
  installedFixtures: number | null;
  installedAverageLux: number | null;
  meetsTarget: boolean | null;
  status: EngineStatus;
  room: ReturnType<typeof getLightingRoomNorm> | null;
  steps: EngineStep[];
  limitation: string;
}

function validPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function validFraction(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= 1;
}

/**
 * Eср = N × Φсв × η × MF / S — следствие определения освещённости E = dФ/dA
 * (п. 3.48) с явно заданными пользователем η и MF. Отсюда N = Eн × S / (Φсв × η × MF).
 */
export function calcLighting(input: LightingInput): LightingResult | null {
  if (
    !validPositive(input.areaM2) ||
    !validPositive(input.targetLux) ||
    !validPositive(input.lumensPerFixture) ||
    !validFraction(input.utilization) ||
    !validFraction(input.maintenanceFactor)
  ) {
    return null;
  }

  const hasInstalled = input.installedFixtures !== undefined;
  if (
    hasInstalled &&
    (!Number.isInteger(input.installedFixtures) || input.installedFixtures! < 0)
  ) {
    return null;
  }

  const effectiveLmPerFixture = input.lumensPerFixture * input.utilization * input.maintenanceFactor;
  const requiredInitialFluxLm = (input.targetLux * input.areaM2) / (input.utilization * input.maintenanceFactor);
  const requiredFixturesExact = (input.targetLux * input.areaM2) / effectiveLmPerFixture;
  const requiredFixtures = Math.max(1, Math.ceil(requiredFixturesExact - Number.EPSILON));
  const averageLuxWithRequired = (requiredFixtures * effectiveLmPerFixture) / input.areaM2;
  const installedFixtures = hasInstalled ? input.installedFixtures! : null;
  const installedAverageLux = installedFixtures === null
    ? null
    : (installedFixtures * effectiveLmPerFixture) / input.areaM2;
  const meetsTarget = installedAverageLux === null
    ? null
    : installedAverageLux + 1e-9 >= input.targetLux;
  const room = input.roomId ? getLightingRoomNorm(input.roomId) ?? null : null;
  const targetNorm = room
    ? `СП 52.13330.2016, прил. Л, табл. Л.1, строка ${room.tableRow}`
    : 'Норма освещённости задана пользователем';
  const targetAnchor = 'sp-52';

  const steps: EngineStep[] = [
    {
      title: 'Нормируемая освещённость',
      formula: `Eн = ${fmt(input.targetLux, 0)} лк`,
      substitution: room
        ? `${room.name}; плоскость нормирования: ${room.plane}.`
        : 'Значение введено вручную; проверьте его по применимому нормативному документу.',
      norm: { label: targetNorm, anchor: targetAnchor },
    },
    {
      title: 'Требуемый начальный световой поток',
      formula: 'ΦΣ = Eн × S / (η × MF)',
      substitution: `ΦΣ = ${fmt(input.targetLux, 0)} × ${fmt(input.areaM2)} / (${fmtK(input.utilization)} × ${fmtK(input.maintenanceFactor)}) = ${fmt(requiredInitialFluxLm, 0)} лм.`,
      norm: { label: 'СП 52.13330.2016, п. 3.36, 3.48, 4.4', anchor: 'sp-52' },
    },
    {
      title: 'Количество светильников',
      formula: 'N = ΦΣ / Φсв, округление вверх',
      substitution: `N = ${fmt(requiredInitialFluxLm, 0)} / ${fmt(input.lumensPerFixture, 0)} = ${fmt(requiredFixturesExact, 2)} → ${requiredFixtures} шт.`,
      norm: { label: targetNorm, anchor: targetAnchor },
    },
  ];

  if (installedAverageLux !== null) {
    steps.push({
      title: 'Проверка установленной системы',
      formula: 'Eср = N × Φсв × η × MF / S',
      substitution: `Eср = ${installedFixtures} × ${fmt(input.lumensPerFixture, 0)} × ${fmtK(input.utilization)} × ${fmtK(input.maintenanceFactor)} / ${fmt(input.areaM2)} = ${fmt(installedAverageLux, 1)} лк.`,
      norm: { label: 'СП 52.13330.2016, п. 3.48', anchor: 'sp-52' },
    });
  }

  return {
    areaM2: input.areaM2,
    targetLux: input.targetLux,
    lumensPerFixture: input.lumensPerFixture,
    utilization: input.utilization,
    maintenanceFactor: input.maintenanceFactor,
    requiredInitialFluxLm,
    requiredFixturesExact,
    requiredFixtures,
    averageLuxWithRequired,
    installedFixtures,
    installedAverageLux,
    meetsTarget,
    status: meetsTarget === false ? 'danger' : meetsTarget ? 'ok' : 'warning',
    room,
    steps,
    limitation: 'Предварительный расчёт средней освещённости. Не проверяет равномерность, UGR, коэффициент пульсации и КЕО; не заменяет точечный светотехнический проект.',
  };
}
