
// ============================================================
//  9 инженерных калькуляторов МОНТАЖ (ядра портированы из СП52,
//  «Освещение» и «Щит» — из архивов Kimi, ядро общее).
//  Каждый расчёт: результат + вердикт по норме + пошаговое решение
//  + чип-ссылки на пункты ПУЭ/ГОСТ (открывают справочник).
// ============================================================

import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  calcCable, calcLoadCurrent, getCurrentTable, getColumnCurrent, INSTALLATION_OPTIONS,
  type CableInput, type PhaseCount, type ConductorMaterial, type LineKind, type InstallationColumn,
} from '@montazh/calc-core/cable'
import { calcBreaker, calcRcd, RCD_LOCATIONS, type BreakerCurveLetter } from '@montazh/calc-core/breaker'
import { calcVoltageDrop } from '@montazh/calc-core/voltageDrop'
import { calcSelectivity, tripZone, type BreakerDevice } from '@montazh/calc-core/selectivity'
import { calcPhaseZero } from '@montazh/calc-core/phaseZero'
import { calcDiameter } from '@montazh/calc-core/diameter'
import { calcLighting } from '@montazh/calc-core/lighting'
import { calculatePanel, type PhaseChoice } from '@montazh/calc-core/panel'
import { fmt, fmtSection } from '@montazh/calc-core/common'
import { deviceName, type ProtectionDevice } from '@montazh/calc-core/selectivity'
import { LIGHTING_ROOM_NORMS } from '@montazh/norms-data/lighting'

function deviceLabel(d: ProtectionDevice): string {
  return deviceName(d)
}
import { APARTMENT_TEMPLATES } from '@montazh/norms-data/templates'
import { BREAKER_RATINGS_A, BREAKER_CURVES, RCD_RATINGS_MA, RCD_TYPES } from '@montazh/norms-data/protection'
import { CalcField, SegGroup, NumInput, SelectInput, ResultPanel, NormChip, SolutionSteps, WarningList, Disclaimer } from '@/components/calc-kit/kit'

export interface CalcProps {
  onOpenNorm: (anchor: string) => void
}

const num = (s: string, fallback = 0): number => {
  const v = Number(String(s).replace(',', '.'))
  return Number.isFinite(v) ? v : fallback
}

/* ==================== 1. Сечение кабеля ==================== */

export function CableCalc({ onOpenNorm }: CalcProps) {
  const [mode, setMode] = useState<'power' | 'current'>('power')
  const [powerKw, setPowerKw] = useState('7')
  const [currentA, setCurrentA] = useState('16')
  const [phasesStr, setPhasesStr] = useState<'1' | '3'>('1')
  const [cosPhi, setCosPhi] = useState('0,95')
  const [material, setMaterial] = useState<ConductorMaterial>('cu')
  const [kind, setKind] = useState<LineKind>('cable')
  const [installId, setInstallId] = useState('cable-three-air')
  const [ambientC, setAmbientC] = useState('25')
  const [bundleCount, setBundleCount] = useState('1')
  const [breakerMode, setBreakerMode] = useState<'auto' | 'fixed'>('auto')
  const [fixedBreaker, setFixedBreaker] = useState('25')

  const phases: PhaseCount = phasesStr === '3' ? 3 : 1

  const install = INSTALLATION_OPTIONS.find((o) => o.id === installId) ?? INSTALLATION_OPTIONS[0]

  const result = useMemo(() => {
    const input: CableInput = {
      mode,
      powerKw: mode === 'power' ? num(powerKw) : undefined,
      currentA: mode === 'current' ? num(currentA) : undefined,
      phases,
      cosPhi: Math.min(1, Math.max(0.5, num(cosPhi, 0.95))),
      material,
      kind: install.kind,
      column: install.column as InstallationColumn,
      ambientC: num(ambientC, 25),
      bundleCount: num(bundleCount, 1),
      breakerA: breakerMode === 'fixed' ? num(fixedBreaker, 0) : 'auto',
    }
    try {
      return calcCable(input)
    } catch {
      return null
    }
  }, [mode, powerKw, currentA, phases, cosPhi, material, install, ambientC, bundleCount, breakerMode, fixedBreaker])
  const materialLabel = material === 'cu' ? 'медь' : 'алюминий'

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4">
          <CalcField label="Ввод нагрузки">
            <SegGroup
              options={[{ value: 'power', label: 'Мощность' }, { value: 'current', label: 'Ток, А' }]}
              value={mode}
              onChange={setMode}
            />
          </CalcField>
          {mode === 'power' ? (
            <CalcField label="Мощность нагрузки" hint="кВт">
              <NumInput value={powerKw} onChange={setPowerKw} min={0} step={0.1} unit="кВт" />
            </CalcField>
          ) : (
            <CalcField label="Ток нагрузки" hint="А">
              <NumInput value={currentA} onChange={setCurrentA} min={0} step={0.5} unit="А" />
            </CalcField>
          )}
          <CalcField label="Сеть">
            <SegGroup
              options={[{ value: '1', label: '1 ф · 230 В' }, { value: '3', label: '3 ф · 400 В' }]}
              value={phasesStr}
              onChange={setPhasesStr}
            />
          </CalcField>
          <div className="grid grid-cols-2 gap-3">
            <CalcField label="cos φ">
              <NumInput value={cosPhi} onChange={setCosPhi} min={0.5} max={1} step={0.01} />
            </CalcField>
            <CalcField label="Материал жилы">
              <SegGroup
                options={[{ value: 'cu', label: 'Медь' }, { value: 'al', label: 'Алюминий' }]}
                value={material}
                onChange={(v) => setMaterial(v as ConductorMaterial)}
              />
            </CalcField>
          </div>
        </div>
        <div className="space-y-4">
          <CalcField label="Тип линии и прокладка">
            <SelectInput
              value={installId}
              onChange={setInstallId}
              options={INSTALLATION_OPTIONS.map((o) => ({ value: o.id, label: `${o.label} · ${o.tableLabel}` }))}
            />
          </CalcField>
          <div className="grid grid-cols-2 gap-3">
            <CalcField label="Температура среды" hint="°C">
              <NumInput value={ambientC} onChange={setAmbientC} min={-50} max={50} step={1} unit="°C" />
            </CalcField>
            <CalcField label="Кабелей в пучке">
              <NumInput value={bundleCount} onChange={setBundleCount} min={1} max={30} step={1} />
            </CalcField>
          </div>
          <CalcField label="Номинал автомата">
            <SegGroup
              options={[{ value: 'auto', label: 'Подобрать' }, { value: 'fixed', label: 'Задать' }]}
              value={breakerMode}
              onChange={(v) => setBreakerMode(v as 'auto' | 'fixed')}
            />
          </CalcField>
          {breakerMode === 'fixed' ? (
            <CalcField label="Заданный номинал">
              <SelectInput
                value={fixedBreaker}
                onChange={setFixedBreaker}
                options={BREAKER_RATINGS_A.map((r) => ({ value: String(r), label: `${r} А` }))}
              />
            </CalcField>
          ) : null}
        </div>
      </div>

      {result ? (
        <>
          <ResultPanel
            status={result.status}
            verdict={result.sectionMm2 ? `Сечение: ${fmtSection(result.sectionMm2)} (${materialLabel}) · автомат ${result.breakerA ?? '—'} А` : 'Сечение подобрать не удалось'}
            rows={[
              { label: 'Ток нагрузки I_B', value: `${fmt(result.ib)} А` },
              { label: 'Поправка k_т · k_пучка', value: `${fmt(result.kTemp)} · ${fmt(result.kBundle)} = ${fmt(result.kTotal)}` },
              { label: 'I_Z таблица → с поправками', value: result.izTable ? `${fmt(result.izTable)} → ${fmt(result.izCorrected ?? 0)} А` : '—' },
              { label: 'Проверка I_B ≤ I_n ≤ I_Z', value: result.coordinationOk === null ? '—' : result.coordinationOk ? 'выполнена ✓' : 'НЕ выполнена ✗', danger: result.coordinationOk === false },
            ]}
            norm={<NormChip label={result.tableRef.label} anchor={result.tableRef.anchor} onOpen={onOpenNorm} />}
          />
          <WarningList items={result.warnings} />
          <SolutionSteps steps={result.steps} />
        </>
      ) : (
        <WarningList items={['Не удалось выполнить расчёт — проверьте введённые значения.']} />
      )}
      <Disclaimer />
    </div>
  )
}

/* ==================== 2. Автомат и УЗО ==================== */

export function BreakerCalc({ onOpenNorm }: CalcProps) {
  const [powerKw, setPowerKw] = useState('7')
  const [phasesStr, setPhasesStr] = useState<'1' | '3'>('1')
  const [cosPhi, setCosPhi] = useState('0,95')
  const [curve, setCurve] = useState<BreakerCurveLetter>('C')
  const [hasMotor, setHasMotor] = useState(false)
  const [sectionMm2, setSectionMm2] = useState('2,5')

  // УЗО
  const [rcdOn, setRcdOn] = useState(true)
  const [location, setLocation] = useState<string>(RCD_LOCATIONS[0].id)
  const [lengthM, setLengthM] = useState('25')
  const [rcdType, setRcdType] = useState<'AC' | 'A'>('A')

  const phases: PhaseCount = phasesStr === '3' ? 3 : 1

  const breaker = useMemo(() => {
    const { ib } = calcLoadCurrent({ mode: 'power', powerKw: num(powerKw), phases, cosPhi: Math.min(1, Math.max(0.5, num(cosPhi, 0.95))) })
    try {
      return { ib, res: calcBreaker({ ib, curve, hasMotorLoads: hasMotor, sectionMm2: num(sectionMm2) }) }
    } catch {
      return null
    }
  }, [powerKw, phases, cosPhi, curve, hasMotor, sectionMm2])

  const rcd = useMemo(() => {
    if (!rcdOn || !breaker) return null
    try {
      return calcRcd({ location: location as never, loadA: breaker.ib, lengthM: num(lengthM), rcdType })
    } catch {
      return null
    }
  }, [rcdOn, breaker, location, lengthM, rcdType])

  const bRes = breaker?.res

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4">
          <CalcField label="Мощность нагрузки" hint="кВт">
            <NumInput value={powerKw} onChange={setPowerKw} min={0} step={0.1} unit="кВт" />
          </CalcField>
          <CalcField label="Сеть">
            <SegGroup
              options={[{ value: '1', label: '1 ф · 230 В' }, { value: '3', label: '3 ф · 400 В' }]}
              value={phasesStr}
              onChange={setPhasesStr}
            />
          </CalcField>
          <div className="grid grid-cols-2 gap-3">
            <CalcField label="cos φ">
              <NumInput value={cosPhi} onChange={setCosPhi} min={0.5} max={1} step={0.01} />
            </CalcField>
            <CalcField label="Сечение жилы" hint="мм²">
              <NumInput value={sectionMm2} onChange={setSectionMm2} min={0.5} step={0.5} unit="мм²" />
            </CalcField>
          </div>
        </div>
        <div className="space-y-4">
          <CalcField label="Характеристика расцепителя">
            <SegGroup
              options={BREAKER_CURVES.map((c) => ({ value: c.curve, label: c.curve }))}
              value={curve}
              onChange={(v) => setCurve(v as BreakerCurveLetter)}
            />
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              B: 3–5·I_n (свет, длинные линии) · C: 5–10·I_n (розетки, универсальная) · D: 10–20·I_n (двигатели, сварка)
            </p>
          </CalcField>
          <CalcField label="Пусковые токи (двигатели, сварка)">
            <SegGroup
              options={[{ value: 'no', label: 'Нет' }, { value: 'yes', label: 'Есть' }]}
              value={hasMotor ? 'yes' : 'no'}
              onChange={(v) => setHasMotor(v === 'yes')}
            />
          </CalcField>
        </div>
      </div>

      {bRes && breaker ? (
        <>
          <ResultPanel
            status={bRes.status}
            verdict={`Автомат: ${bRes.ratingA ?? '—'} А · кривая ${curve}`}
            rows={[
              { label: 'Расчётный ток I_B', value: `${fmt(breaker.ib)} А` },
              { label: 'Кратность срабатывания', value: bRes.tripMinA != null && bRes.tripMaxA != null ? `${fmt(bRes.tripMinA, 0)}–${fmt(bRes.tripMaxA, 0)} А` : '—' },
              { label: 'Проверка кабеля (I_Z ≥ I_n)', value: bRes.coordinationOk === null ? 'сечение не задано' : bRes.coordinationOk ? 'выполнена ✓' : 'автомат больше допустимого тока кабеля ✗', danger: bRes.coordinationOk === false },
            ]}
            norm={<>
              <NormChip label="ГОСТ IEC 60898-1-2020" anchor="gost-60898" onOpen={onOpenNorm} />
              <NormChip label="ПУЭ 3.1.4" anchor="pue-3-1-4" onOpen={onOpenNorm} />
            </>}
          />
          <WarningList items={bRes.warnings} />
          <SolutionSteps steps={bRes.steps} />
        </>
      ) : (
        <WarningList items={['Не удалось выполнить расчёт — проверьте введённые значения.']} />
      )}

      <div className="rounded-xl border p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h4 className="text-sm font-bold">Подбор УЗО</h4>
          <SegGroup
            options={[{ value: 'off', label: 'Без УЗО' }, { value: 'on', label: 'С УЗО' }]}
            value={rcdOn ? 'on' : 'off'}
            onChange={(v) => setRcdOn(v === 'on')}
            className="w-44"
          />
        </div>
        {rcdOn && rcd && breaker ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-4">
              <CalcField label="Где стоит линия">
                <SelectInput
                  value={location}
                  onChange={setLocation}
                  options={RCD_LOCATIONS.map((l) => ({ value: l.id, label: l.label }))}
                />
                <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{RCD_LOCATIONS.find((l) => l.id === location)?.normText}</p>
              </CalcField>
              <CalcField label="Тип УЗО">
                <SegGroup
                  options={(Object.keys(RCD_TYPES) as ('AC' | 'A')[]).map((t) => ({ value: t, label: RCD_TYPES[t] }))}
                  value={rcdType}
                  onChange={(v) => setRcdType(v as 'AC' | 'A')}
                />
              </CalcField>
            </div>
            <div className="space-y-4">
              <CalcField label="Длина линии" hint="м">
                <NumInput value={lengthM} onChange={setLengthM} min={0} step={1} unit="м" />
              </CalcField>
              <ResultPanel
                status={rcd.status}
                verdict={`УЗО: ${rcd.ratingMa} мА · тип ${rcdType}`}
                rows={[
                  { label: 'Ток нагрузки группы', value: `${fmt(breaker.ib)} А` },
                  { label: 'Фоновая утечка (оценка)', value: `${fmt(rcd.leakageMa)} мА` },
                  { label: 'Допустимая утечка = I_Δn / 3', value: `${fmt(rcd.leakageLimitMa)} мА` },
                  { label: 'Максимум по норме для места', value: `${rcd.requiredMaxMa} мА` },
                  { label: 'Утечка в допуске', value: rcd.leakageOk ? 'да ✓' : 'нет ✗', danger: !rcd.leakageOk },
                ]}
                norm={<NormChip label="ПУЭ 7.1.83" anchor="pue-7-1-83" onOpen={onOpenNorm} />}
              />
              <WarningList items={rcd.warnings} />
            </div>
          </div>
        ) : null}
      </div>
      <Disclaimer />
    </div>
  )
}

/* ==================== 3. Падение напряжения ==================== */

export function VoltageDropCalc({ onOpenNorm }: CalcProps) {
  const [mode, setMode] = useState<'power' | 'current'>('power')
  const [powerKw, setPowerKw] = useState('3')
  const [currentA, setCurrentA] = useState('13,6')
  const [phasesStr, setPhasesStr] = useState<'1' | '3'>('1')
  const [cosPhi, setCosPhi] = useState('0,95')
  const [lengthM, setLengthM] = useState('30')
  const [sectionMm2, setSectionMm2] = useState('2,5')
  const [material, setMaterial] = useState<ConductorMaterial>('cu')
  const [loadType, setLoadType] = useState<'lighting' | 'other'>('other')

  const phases: PhaseCount = phasesStr === '3' ? 3 : 1

  const result = useMemo(() => {
    try {
      return calcVoltageDrop({
        phases,
        mode,
        powerKw: num(powerKw),
        currentA: num(currentA),
        cosPhi: Math.min(1, Math.max(0.5, num(cosPhi, 0.95))),
        lengthM: num(lengthM),
        sectionMm2: num(sectionMm2, 1.5),
        material,
        loadType,
      })
    } catch {
      return null
    }
  }, [mode, powerKw, currentA, phases, cosPhi, lengthM, sectionMm2, material, loadType])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4">
          <CalcField label="Ввод нагрузки">
            <SegGroup
              options={[{ value: 'power', label: 'Мощность' }, { value: 'current', label: 'Ток, А' }]}
              value={mode}
              onChange={setMode}
            />
          </CalcField>
          {mode === 'power' ? (
            <CalcField label="Мощность" hint="кВт">
              <NumInput value={powerKw} onChange={setPowerKw} min={0} step={0.1} unit="кВт" />
            </CalcField>
          ) : (
            <CalcField label="Ток" hint="А">
              <NumInput value={currentA} onChange={setCurrentA} min={0} step={0.5} unit="А" />
            </CalcField>
          )}
          <CalcField label="Сеть">
            <SegGroup
              options={[{ value: '1', label: '1 ф · 230 В' }, { value: '3', label: '3 ф · 400 В' }]}
              value={phasesStr}
              onChange={setPhasesStr}
            />
          </CalcField>
          <div className="grid grid-cols-2 gap-3">
            <CalcField label="cos φ">
              <NumInput value={cosPhi} onChange={setCosPhi} min={0.5} max={1} step={0.01} />
            </CalcField>
            <CalcField label="Тип нагрузки">
              <SegGroup
                options={[{ value: 'other', label: 'Силовая 5%' }, { value: 'lighting', label: 'Свет 3%' }]}
                value={loadType}
                onChange={(v) => setLoadType(v as 'lighting' | 'other')}
              />
            </CalcField>
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <CalcField label="Длина линии" hint="в одну сторону">
              <NumInput value={lengthM} onChange={setLengthM} min={0} step={1} unit="м" />
            </CalcField>
            <CalcField label="Сечение жилы" hint="мм²">
              <NumInput value={sectionMm2} onChange={setSectionMm2} min={0.5} step={0.5} unit="мм²" />
            </CalcField>
          </div>
          <CalcField label="Материал жилы">
            <SegGroup
              options={[{ value: 'cu', label: 'Медь' }, { value: 'al', label: 'Алюминий' }]}
              value={material}
              onChange={(v) => setMaterial(v as ConductorMaterial)}
            />
          </CalcField>
        </div>
      </div>

      {result ? (
        <>
          <ResultPanel
            status={result.status}
            verdict={`ΔU = ${fmt(result.deltaUpc)} % · норма ≤ ${fmt(result.limitPc)} % ${result.withinLimit ? '— проходит ✓' : '— НЕ проходит ✗'}`}
            rows={[
              { label: 'Падение напряжения', value: `${fmt(result.deltaUv)} В (${fmt(result.deltaUpc)} %)`, danger: !result.withinLimit },
              { label: 'Допустимо по норме', value: `≤ ${fmt(result.limitBasePc)} %${result.longLineBonusPc ? ` + ${fmt(result.longLineBonusPc)} % (линия > 100 м)` : ''}` },
              { label: 'Сопротивление жилы R₀', value: result.r0 ? `${fmt(result.r0, 3)} Ом/км` : '—' },
              { label: 'Ток нагрузки в расчёте', value: `${fmt(result.currentA)} А · ${result.voltageV} В` },
            ]}
            norm={<>
              <NormChip label="ГОСТ Р 50571.5.52, прил. G" anchor="gost-50571-g" onOpen={onOpenNorm} />
              <NormChip label="ГОСТ 32144-2013" anchor="gost-32144" onOpen={onOpenNorm} />
            </>}
          />
          {result.suggestions?.length ? (
            <WarningList items={result.suggestions.map((s) => `Сечение ${fmtSection(s.sectionMm2)}: ΔU = ${fmt(s.deltaUpc)} % ${s.ok ? '— проходит ✓' : '— всё ещё больше нормы ✗'}`)} />
          ) : null}
          <SolutionSteps steps={result.steps} />
        </>
      ) : (
        <WarningList items={['Не удалось выполнить расчёт — проверьте введённые значения.']} />
      )}
      <Disclaimer />
    </div>
  )
}

/* ==================== 4. Шаблоны квартиры ==================== */

export function ApartmentCalc({ onOpenNorm }: CalcProps) {
  const [areaM2, setAreaM2] = useState('60')
  const area = num(areaM2, 60)
  const groups = useMemo(() => {
    const socketsCount = Math.max(2, Math.ceil(area / 20))
    const lightCount = Math.max(1, Math.ceil(area / 30))
    return APARTMENT_TEMPLATES.map((t) => ({
      ...t,
      count: t.id === 'sockets' ? socketsCount : t.id === 'lighting' ? lightCount : 1,
    }))
  }, [area])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <CalcField label="Площадь квартиры" hint="для числа групп">
          <NumInput value={areaM2} onChange={setAreaM2} min={10} step={1} unit="м²" />
        </CalcField>
        <div className="rounded-lg border bg-muted/30 p-3 text-[12.5px] leading-snug text-muted-foreground">
          Типовые группы жилой квартиры по практике, согласованной с ПУЭ 7.1 и СП 256.1325800.2016.
          Минимальные сечения групповых линий — СП 256, п. 12.3: свет ≥ 1,5 мм², розетки 2,5 мм².
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <div key={g.id} className="rounded-xl border p-4">
            <div className="flex items-start justify-between gap-2">
              <h4 className="font-bold">{g.title}</h4>
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">×{g.count}</span>
            </div>
            <dl className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Кабель</dt><dd className="font-mono font-semibold">{g.cable}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Автомат</dt><dd className="font-mono font-semibold">{g.breakerA} А{g.breakerCurve ? ` · ${g.breakerCurve}` : ''}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">УЗО</dt><dd className="font-mono font-semibold">{g.rcdMa ? `${g.rcdMa} мА${g.rcdType ? ` · ${g.rcdType}` : ''}` : '—'}</dd></div>
            </dl>
            {g.note ? <p className="mt-2 text-[11.5px] text-muted-foreground">{g.note}</p> : null}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <NormChip label="СП 256, п. 12.3" anchor="sp-256-12-3" onOpen={onOpenNorm} />
              <NormChip label="ПУЭ 7.1.79" anchor="pue-7-1-79" onOpen={onOpenNorm} />
            </div>
          </div>
        ))}
      </div>
      <Disclaimer text="Шаблоны — типовая практика, а не норма: состав групп и сечения уточняются проектом и фактическими нагрузками." />
    </div>
  )
}

/* ==================== 5. Сечение по диаметру жилы ==================== */

export function DiameterCalc({ onOpenNorm }: CalcProps) {
  const [declared, setDeclared] = useState('2,5')
  const [wireD, setWireD] = useState('1,7')
  const [wires, setWires] = useState('1')
  const [material, setMaterial] = useState<'cu' | 'al'>('cu')

  const result = useMemo(() => {
    try {
      return calcDiameter({ declaredSectionMm2: num(declared), wireDiameterMm: num(wireD), wiresCount: Math.max(1, num(wires, 1)), material: material === 'cu' ? 'Cu' : 'Al' })
    } catch {
      return null
    }
  }, [declared, wireD, wires, material])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4">
          <CalcField label="Заявленное сечение (маркировка)" hint="мм²">
            <NumInput value={declared} onChange={setDeclared} min={0.5} step={0.5} unit="мм²" />
          </CalcField>
          <CalcField label="Диаметр одной проволоки" hint="штангенциркулем">
            <NumInput value={wireD} onChange={setWireD} min={0.1} step={0.01} unit="мм" />
          </CalcField>
        </div>
        <div className="space-y-4">
          <CalcField label="Проволок в жиле" hint="1 — монолитная">
            <NumInput value={wires} onChange={setWires} min={1} step={1} />
          </CalcField>
          <CalcField label="Материал жилы">
            <SegGroup
              options={[{ value: 'cu', label: 'Медь' }, { value: 'al', label: 'Алюминий' }]}
              value={material}
              onChange={(v) => setMaterial(v as 'cu' | 'al')}
            />
          </CalcField>
        </div>
      </div>

      {result ? (
        <>
          <ResultPanel
            status={result.status}
            verdict={`Фактическое сечение: ${fmt(result.actualSectionMm2)} мм² · заявлено ${fmt(num(declared))} мм²`}
            rows={[
              { label: 'S = π·d²/4 · n', value: `${fmt(result.actualSectionMm2)} мм²` },
              { label: 'Занижение', value: `${fmt(result.understatementPercent)} %`, danger: result.status !== 'ok' },
              { label: 'Допустимо по ГОСТ 22483', value: result.understatementPercent <= 10 ? 'до 10 % ✓' : result.understatementPercent <= 20 ? 'до 20 % (класс 2) — на грани' : 'превышено ✗', danger: result.status === 'danger' },
              { label: 'Эталонный d моножилы (класс 1)', value: result.nominalDiameterMm ? `${fmt(result.nominalDiameterMm)} мм` : '—' },
              ...(result.resistance ? [
                { label: 'Норма сопротивления (ГОСТ)', value: `${fmt(result.resistance.normOhmPerKm, 1)} Ом/км` },
                { label: 'Ожидаемое сопротивление', value: `${fmt(result.resistance.expectedOhmPerKm, 1)} Ом/км ${result.resistance.exceeds ? '— выше нормы ✗' : '— в норме ✓'}`, danger: result.resistance.exceeds },
              ] : []),
            ]}
            norm={<NormChip label="ГОСТ 22483-2012" anchor="gost-22483" onOpen={onOpenNorm} />}
          />
          {result.understatementPercent > 20 ? (
            <WarningList items={['Занижение сечения превышает допуск ГОСТ 22483-2012 — кабель не соответствует маркировке. Использовать нельзя: перегрев и пожар.']} />
          ) : null}
          <Disclaimer text="Замеряйте диаметр жилы штангенциркулем в трёх местах, берите минимальный. Контроль по сопротивлению — по таблице ГОСТ 22483-2012." />
        </>
      ) : (
        <WarningList items={['Не удалось выполнить расчёт — проверьте введённые значения.']} />
      )}
      <Disclaimer />
    </div>
  )
}

/* ==================== 6. Селективность защит (Pro) ==================== */

export function SelectivityCalc({ onOpenNorm }: CalcProps) {
  const [upRating, setUpRating] = useState('40')
  const [upCurve, setUpCurve] = useState<BreakerDevice['curve']>('C')
  const [downRating, setDownRating] = useState('16')
  const [downCurve, setDownCurve] = useState<BreakerDevice['curve']>('C')

  const upstream: BreakerDevice = useMemo(() => ({ kind: 'breaker', ratingA: num(upRating, 40), curve: upCurve }), [upRating, upCurve])
  const downstream: BreakerDevice = useMemo(() => ({ kind: 'breaker', ratingA: num(downRating, 16), curve: downCurve }), [downRating, downCurve])

  const result = useMemo(() => {
    try {
      return calcSelectivity({ upstream, downstream })
    } catch {
      return null
    }
  }, [upstream, downstream])

  const upZone = tripZone(upstream)
  const downZone = tripZone(downstream)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-xl border p-4">
          <h4 className="text-sm font-bold">Вводной (вышестоящий)</h4>
          <CalcField label="Номинал">
            <SelectInput value={upRating} onChange={setUpRating} options={BREAKER_RATINGS_A.map((r) => ({ value: String(r), label: `${r} А` }))} />
          </CalcField>
          <CalcField label="Кривая">
            <SegGroup options={BREAKER_CURVES.map((c) => ({ value: c.curve, label: c.curve }))} value={upCurve} onChange={(v) => setUpCurve(v as BreakerDevice['curve'])} />
          </CalcField>
          <p className="font-mono text-[11.5px] text-muted-foreground">Зона ЭМ расцепления: {fmt(upZone.minA, 0)}–{fmt(upZone.maxA, 0)} А</p>
        </div>
        <div className="space-y-3 rounded-xl border p-4">
          <h4 className="text-sm font-bold">Групповой (нижестоящий)</h4>
          <CalcField label="Номинал">
            <SelectInput value={downRating} onChange={setDownRating} options={BREAKER_RATINGS_A.map((r) => ({ value: String(r), label: `${r} А` }))} />
          </CalcField>
          <CalcField label="Кривая">
            <SegGroup options={BREAKER_CURVES.map((c) => ({ value: c.curve, label: c.curve }))} value={downCurve} onChange={(v) => setDownCurve(v as BreakerDevice['curve'])} />
          </CalcField>
          <p className="font-mono text-[11.5px] text-muted-foreground">Зона ЭМ расцепления: {fmt(downZone.minA, 0)}–{fmt(downZone.maxA, 0)} А</p>
        </div>
      </div>

      {result ? (
        <>
          <ResultPanel
            status={result.status}
            verdict={result.verdict}
            rows={result.checks.map((c) => ({ label: c.title, value: c.status === 'ok' ? 'ок ✓' : c.status === 'warning' ? 'условно' : 'не обеспечено ✗', danger: c.status !== 'ok' }))}
            norm={<>
              <NormChip label="ГОСТ IEC 60898-1-2020" anchor="gost-60898" onOpen={onOpenNorm} />
              <NormChip label="ПУЭ 7.1.73" anchor="pue-7-1-73" onOpen={onOpenNorm} />
            </>}
          />
          <div className="rounded-lg border bg-card">
            <ol className="divide-y">
              {result.checks.map((c, i) => (
                <li key={c.id} className="px-4 py-3">
                  <p className="text-sm font-semibold">{i + 1}. {c.title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{c.text}</p>
                </li>
              ))}
            </ol>
          </div>
          {result.suggestions?.length ? (
            <WarningList items={result.suggestions.map((s) => `${s.title}${s.upstream ? ` — вводной ${deviceLabel(s.upstream)}` : ''}${s.downstream ? `, групповой ${deviceLabel(s.downstream)}` : ''}`)} />
          ) : null}
        </>
      ) : (
        <WarningList items={['Не удалось выполнить расчёт — проверьте введённые значения.']} />
      )}
      <Disclaimer text="Расчёт по зонам токов мгновенного расцепления (ГОСТ IEC 60898-1). Точную карту селективности даёт каталог производителя." />
    </div>
  )
}

/* ==================== 7. Петля фаза–нуль (Pro) ==================== */

export function PhaseZeroCalc({ onOpenNorm }: CalcProps) {
  const [lengthM, setLengthM] = useState('35')
  const [sectionMm2, setSectionMm2] = useState('2,5')
  const [material, setMaterial] = useState<'Cu' | 'Al'>('Cu')
  const [rating, setRating] = useState('16')
  const [curve, setCurve] = useState<'B' | 'C' | 'D'>('C')
  const [zExt, setZExt] = useState('0,3')

  const result = useMemo(() => {
    try {
      return calcPhaseZero({
        lengthM: num(lengthM),
        sectionMm2: num(sectionMm2, 1.5),
        material,
        breakerRatingA: num(rating, 16),
        curve,
        zExternalOhm: num(zExt, 0.3),
      })
    } catch {
      return null
    }
  }, [lengthM, sectionMm2, material, rating, curve, zExt])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <CalcField label="Длина линии" hint="до дальней точки">
              <NumInput value={lengthM} onChange={setLengthM} min={0} step={1} unit="м" />
            </CalcField>
            <CalcField label="Сечение жилы" hint="мм²">
              <NumInput value={sectionMm2} onChange={setSectionMm2} min={0.5} step={0.5} unit="мм²" />
            </CalcField>
          </div>
          <CalcField label="Материал жилы">
            <SegGroup
              options={[{ value: 'Cu', label: 'Медь' }, { value: 'Al', label: 'Алюминий' }]}
              value={material}
              onChange={(v) => setMaterial(v as 'Cu' | 'Al')}
            />
          </CalcField>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <CalcField label="Автомат">
              <SelectInput value={rating} onChange={setRating} options={BREAKER_RATINGS_A.map((r) => ({ value: String(r), label: `${r} А` }))} />
            </CalcField>
            <CalcField label="Кривая">
              <SegGroup options={[{ value: 'B', label: 'B' }, { value: 'C', label: 'C' }, { value: 'D', label: 'D' }]} value={curve} onChange={(v) => setCurve(v as 'B' | 'C' | 'D')} />
            </CalcField>
          </div>
          <CalcField label="Сопротивление внешней сети Z_тр" hint="Ом, у ввода ≈ 0,3">
            <NumInput value={zExt} onChange={setZExt} min={0} step={0.05} unit="Ом" />
          </CalcField>
        </div>
      </div>

      {result ? (
        <>
          <ResultPanel
            status={result.status}
            verdict={`I_КЗ = ${fmt(result.iScA, 0)} А · отключение ≤ ${result.disconnectTimeS} с: ${result.passes ? 'обеспечено ✓' : 'НЕ обеспечено ✗'}`}
            rows={[
              { label: 'Сопротивление линии', value: `${fmt(result.zLineOhm)} Ом` },
              { label: 'Полное сопротивление петли', value: `${fmt(result.zTotalOhm)} Ом` },
              { label: 'Ток однофазного КЗ', value: `${fmt(result.iScA, 0)} А` },
              { label: 'Порог ЭМ расцепления', value: `${fmt(result.requiredIscA, 0)} А (${curve})` },
              { label: 'Запас по току КЗ', value: `${fmt(result.marginPercent, 0)} %`, danger: result.marginPercent < 0 },
            ]}
            norm={<>
              <NormChip label="ПУЭ 1.7.79" anchor="pue-1-7-79" onOpen={onOpenNorm} />
              <NormChip label="ПУЭ 7.1.72" anchor="pue-7-1-72" onOpen={onOpenNorm} />
            </>}
          />
          {result.suggestions && (result.suggestions.biggerSection || result.suggestions.softerBreaker || result.suggestions.rcdRequired) ? (
            <WarningList
              items={[
                ...(result.suggestions.biggerSection
                  ? [`Увеличить сечение до ${fmtSection(result.suggestions.biggerSection.sectionMm2)}: I_КЗ ≈ ${fmt(result.suggestions.biggerSection.iScA, 0)} А`]
                  : []),
                ...(result.suggestions.softerBreaker
                  ? [`Смягчить автомат до ${result.suggestions.softerBreaker.ratingA} А (${result.suggestions.softerBreaker.curve}) — порог ${fmt(result.suggestions.softerBreaker.requiredIscA, 0)} А`]
                  : []),
                ...(result.suggestions.rcdRequired ? ['По ПУЭ 7.1.72 обязательна установка УЗО — автомат не обеспечивает отключение за 0,4 с'] : []),
              ]}
            />
          ) : null}
          <Disclaimer text="Оценочный расчёт по удельным сопротивлениям ГОСТ 22483-2012 с нагревом жилы до 70 °C (k = 1,5). Точное значение даёт приборная замер петли." />
        </>
      ) : (
        <WarningList items={['Не удалось выполнить расчёт — проверьте введённые значения.']} />
      )}
      <Disclaimer text="Оценочный расчёт по удельным сопротивлениям ГОСТ 22483-2012 с нагревом до 70 °C. Точное значение даёт приборная замера петли." />
    </div>
  )
}

/* ==================== 8. Освещение ==================== */

const ROOM_OPTIONS = [
  { value: 'custom', label: 'Своя норма — введу лк вручную' },
  ...LIGHTING_ROOM_NORMS.map((r) => ({ value: r.id, label: `${r.name} — ${r.targetLux} лк` })),
]

export function LightingCalc({ onOpenNorm }: CalcProps) {
  const [roomId, setRoomId] = useState(LIGHTING_ROOM_NORMS[0]?.id ?? 'custom')
  const [area, setArea] = useState('18')
  const [customLux, setCustomLux] = useState('200')
  const [lumens, setLumens] = useState('1600')
  const [utilization, setUtilization] = useState('0,55')
  const [maintenance, setMaintenance] = useState('0,8')
  const [installed, setInstalled] = useState('')

  const room = LIGHTING_ROOM_NORMS.find((r) => r.id === roomId) ?? null
  const targetLux = room ? room.targetLux : num(customLux)

  const result = useMemo(() => calcLighting({
    areaM2: num(area),
    targetLux,
    lumensPerFixture: num(lumens),
    utilization: num(utilization, 0.5),
    maintenanceFactor: num(maintenance, 0.8),
    installedFixtures: installed.trim() === '' ? undefined : Math.max(0, Math.round(num(installed))),
    roomId: room?.id,
  }), [area, targetLux, lumens, utilization, maintenance, installed, room])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4">
          <CalcField label="Помещение (СП 52, прил. Л)">
            <SelectInput value={roomId} onChange={setRoomId} options={ROOM_OPTIONS} />
          </CalcField>
          {room ? (
            <p className="text-xs text-muted-foreground">Плоскость нормирования: {room.plane}.</p>
          ) : (
            <CalcField label="Норма освещённости" hint="лк, вручную">
              <NumInput value={customLux} onChange={setCustomLux} min={20} step={10} unit="лк" />
            </CalcField>
          )}
          <CalcField label="Площадь помещения">
            <NumInput value={area} onChange={setArea} min={1} step={0.5} unit="м²" />
          </CalcField>
        </div>
        <div className="space-y-4">
          <CalcField label="Световой поток светильника" hint="на упаковке лампы">
            <NumInput value={lumens} onChange={setLumens} min={100} step={100} unit="лм" />
          </CalcField>
          <CalcField label="Коэффициент использования η" hint="0,25–0,7 по светильнику и комнате">
            <NumInput value={utilization} onChange={setUtilization} min={0.05} max={1} step={0.05} />
          </CalcField>
          <CalcField label="Коэффициент эксплуатации MF" hint="обычно 0,8 — загрязнение и старение">
            <NumInput value={maintenance} onChange={setMaintenance} min={0.5} max={1} step={0.05} />
          </CalcField>
          <CalcField label="Уже установлено светильников" hint="необязательно — тогда проверим">
            <NumInput value={installed} onChange={setInstalled} min={0} step={1} placeholder="—" />
          </CalcField>
        </div>
      </div>

      {result ? (
        <>
          <ResultPanel
            status={result.installedAverageLux !== null ? result.status : 'ok'}
            verdict={
              result.installedAverageLux !== null
                ? `Установлено ${result.installedFixtures} шт → Eср ≈ ${fmt(result.installedAverageLux, 1)} лк из нужных ${fmt(targetLux, 0)} лк`
                : `Нужно ${result.requiredFixtures} светильников → Eср ≈ ${fmt(result.averageLuxWithRequired, 1)} лк`
            }
            rows={[
              { label: 'Требуемый световой поток ΦΣ = Eн·S/(η·MF)', value: `${fmt(result.requiredInitialFluxLm, 0)} лм` },
              { label: 'Расчётное число N = ΦΣ/Φсв', value: `${fmt(result.requiredFixturesExact, 2)} → ${result.requiredFixtures} шт` },
              ...(result.installedAverageLux !== null
                ? [
                    { label: 'Eср с установленными', value: `${fmt(result.installedAverageLux, 1)} лк`, danger: result.meetsTarget === false },
                    { label: 'Вывод', value: result.meetsTarget ? 'норма выполнена ✓' : 'темнее нормы ✗', danger: result.meetsTarget === false },
                  ]
                : []),
            ]}
            norm={<NormChip label={room ? `СП 52.13330.2016, табл. Л.1, стр. ${room.tableRow}` : 'СП 52.13330.2016'} anchor="sp-52" onOpen={onOpenNorm} />}
          />
          <SolutionSteps steps={result.steps} />
          <Disclaimer text={result.limitation} />
        </>
      ) : (
        <WarningList items={['Не удалось выполнить расчёт — проверьте введённые значения.']} />
      )}
      <Disclaimer />
    </div>
  )
}

/* ==================== 9. Щит: распределение по фазам ==================== */

interface PanelRow {
  id: string
  name: string
  powerKw: string
  cosPhi: string
  demand: string
  phase: PhaseChoice
  socket: boolean
}

const PHASE_OPTIONS = [
  { value: 'auto', label: 'Авто' },
  { value: 'L1', label: 'L1' },
  { value: 'L2', label: 'L2' },
  { value: 'L3', label: 'L3' },
]

let panelRowSeq = 0
const makeRow = (name: string, powerKw: string, cosPhi: string, demand: string, socket: boolean): PanelRow => ({
  id: `prow-${Date.now()}-${panelRowSeq++}`,
  name, powerKw, cosPhi, demand, phase: 'auto', socket,
})

export function PanelCalc({ onOpenNorm }: CalcProps) {
  const [rows, setRows] = useState<PanelRow[]>([
    makeRow('Розетки', '2.5', '0.95', '0.8', true),
    makeRow('Освещение', '0.6', '0.95', '0.9', false),
    makeRow('Варочная панель', '6', '0.98', '1', false),
  ])

  const upd = (id: string, patch: Partial<PanelRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const result = useMemo(
    () =>
      calculatePanel(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          powerKw: num(r.powerKw),
          cosPhi: num(r.cosPhi, 0.95) || 0.95,
          demandFactor: Math.min(1, Math.max(0, num(r.demand, 1))),
          phase: r.phase,
          socket: r.socket,
        })),
      ),
    [rows],
  )

  const status = result.loads.some((l) => l.breakerA === null)
    ? 'danger'
    : result.warnings.length > 0
      ? 'warning'
      : 'ok'

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Перечислите группы щита — однофазные «Авто» раскладываются по фазам жадно:
        самая тяжёлая группа идёт на наименее загруженную фазу.
      </p>

      <div className="space-y-3">
        {rows.map((r, i) => {
          const lr = result.loads[i]
          return (
            <div key={r.id} className="rounded-xl border bg-card p-3">
              <div className="mb-2 flex items-center gap-2">
                <input
                  value={r.name}
                  onChange={(e) => upd(r.id, { name: e.target.value })}
                  placeholder={`Группа ${i + 1}`}
                  className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/30"
                />
                <button
                  type="button"
                  aria-label="Удалить группу"
                  onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.id !== r.id) : rs))}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <CalcField label="Мощность">
                  <NumInput value={r.powerKw} onChange={(v) => upd(r.id, { powerKw: v })} min={0} step={0.1} unit="кВт" />
                </CalcField>
                <CalcField label="cos φ">
                  <NumInput value={r.cosPhi} onChange={(v) => upd(r.id, { cosPhi: v })} min={0.1} max={1} step={0.01} />
                </CalcField>
                <CalcField label="Кс (спроса)">
                  <NumInput value={r.demand} onChange={(v) => upd(r.id, { demand: v })} min={0} max={1} step={0.05} />
                </CalcField>
                <CalcField label="Фаза">
                  <SelectInput value={r.phase} onChange={(v) => upd(r.id, { phase: v as PhaseChoice })} options={PHASE_OPTIONS} />
                </CalcField>
              </div>
              <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={r.socket}
                  onChange={(e) => upd(r.id, { socket: e.target.checked })}
                  className="h-4 w-4 accent-[#0F2B4A]"
                />
                Розеточная группа → нужно УЗО 30 мА
              </label>
              {lr ? (
                <p className="mt-1 border-t pt-2 font-mono text-xs text-muted-foreground">
                  {lr.phase} · I = {fmt(lr.currentA)} А · автомат {lr.breakerA ? `${lr.breakerA} А` : '— нет в ряду до 63 А'}{lr.rcdMa ? ' · УЗО 30 мА' : ''}
                </p>
              ) : null}
            </div>
          )
        })}
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => setRows((rs) => [...rs, makeRow('', '1', '0.95', '1', false)])}
      >
        <Plus className="h-4 w-4" />
        Добавить группу
      </Button>

      <ResultPanel
        status={status}
        verdict={`Вводной автомат: ${result.mainBreakerA ? `${result.mainBreakerA} А` : 'вне ряда 63 А'} · перекос фаз ${fmt(result.imbalancePercent, 0)} %`}
        rows={[
          { label: 'Фазы L1 / L2 / L3', value: `${fmt(result.phaseCurrents.L1, 1)} / ${fmt(result.phaseCurrents.L2, 1)} / ${fmt(result.phaseCurrents.L3, 1)} А` },
          { label: 'Установленная мощность', value: `${fmt(result.installedPowerKw, 2)} кВт` },
          { label: 'Расчётная (с Кс)', value: `${fmt(result.designPowerKw, 2)} кВт` },
        ]}
        norm={<NormChip label="ПУЭ 7 изд. · ГОСТ Р 50571.5.52" anchor="pue-1-3-4" onOpen={onOpenNorm} />}
      />
      {result.warnings.length > 0 ? <WarningList items={result.warnings} /> : null}
      <Disclaimer text="Раскладка — инженерная рекомендация, а не нормативный допуск: финальную схему щита проверяет электрик по замерам и одновременности работы групп." />
    </div>
  )
}
