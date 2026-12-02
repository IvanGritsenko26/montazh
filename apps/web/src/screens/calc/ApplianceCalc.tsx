/**
 * «Прибор → решение»: выбор прибора → кабель с маркой, автомат, УЗО/АВДТ одним экраном.
 * Тонкий слой поверх planBoard (одна линия), формулы не дублируются.
 */
import { useMemo, useState } from 'react';
import { BOARD_GROUP_PRESETS, CABLE_PRICE_PER_M, DEVICE_PRICES } from '@montazh/norms-data/board';
import { ToEstimateButton } from '@/components/ToEstimateButton';
import { lineMaterialPrices, rowsFromLine } from '@/features/estimate/model';
import { useOverrides, useRegionK } from '@/stores/estimate';
import { planBoard } from '@montazh/calc-core/board';
import { fmt } from '@montazh/calc-core/common';
import { CalcField, Disclaimer, NormChip, NumInput, ResultPanel, SelectInput, WarningList } from '@/components/calc-kit/kit';
import { parseNum } from '@/lib/utils';
import type { CalcProps } from './calcs';

const PRESETS = BOARD_GROUP_PRESETS.filter((p) => p.id !== 'light' && p.id !== 'sockets');

export function ApplianceCalc({ onOpenNorm }: CalcProps) {
  const [presetId, setPresetId] = useState(PRESETS.find((p) => p.id === 'hob')?.id ?? PRESETS[0]!.id);
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]!;
  const [powerKw, setPowerKw] = useState(String(preset.powerKw).replace('.', ','));
  const [lengthM, setLengthM] = useState('15');
  const regionK = useRegionK();
  const overrides = useOverrides();

  const choose = (id: string) => {
    setPresetId(id);
    const p = PRESETS.find((x) => x.id === id);
    if (p) setPowerKw(String(p.powerKw).replace('.', ','));
  };

  const line = useMemo(() => {
    const res = planBoard({
      groups: [{
        id: 'g1', presetId: preset.id, count: 1,
        powerKw: Math.max(0.05, parseNum(powerKw, preset.powerKw)),
        lengthM: Math.max(1, parseNum(lengthM, 15)),
        phases: preset.phases, cosPhi: preset.cosPhi,
        wet: !!preset.wet, motor: !!preset.motor, rcdMode: 'auto', rcbo: false,
      }],
      inputPhases: preset.phases === 3 ? 3 : 1,
      supplyKw: null, fireRcd: false, priceTier: 'budget',
    });
    return res.lines[0] ?? null;
  }, [preset, powerKw, lengthM]);

  const verdict = line
    ? [
        line.cableBrand,
        line.breakerA ? `автомат ${line.curve}${line.breakerA}${line.breakerPoles === 3 ? ' 3P' : ''}` : null,
        line.rcdMa ? `УЗО ${line.rcdMa} мА тип ${line.rcdType}` : null,
      ].filter(Boolean).join(' · ')
    : '';

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <CalcField label="Прибор">
          <SelectInput value={presetId} onChange={choose} options={PRESETS.map((p) => ({ value: p.id, label: p.title }))} />
        </CalcField>
        <div className="grid grid-cols-2 gap-3">
          <CalcField label="Мощность" hint="с шильдика">
            <NumInput value={powerKw} onChange={setPowerKw} unit="кВт" />
          </CalcField>
          <CalcField label="Длина линии">
            <NumInput value={lengthM} onChange={setLengthM} unit="м" />
          </CalcField>
        </div>
      </div>
      {preset.note ? <p className="text-sm text-muted-foreground">{preset.note}</p> : null}
      {line ? (
        <>
          <ResultPanel
            status={line.warnings.length ? 'warning' : 'ok'}
            verdict={verdict}
            rows={[
              { label: 'Расчётный ток', value: `${fmt(line.ib)} А` },
              { label: 'Сечение', value: line.sectionMm2 ? `${fmt(line.sectionMm2, 1)} мм²` : '—' },
              { label: 'Кабель с запасом', value: `${fmt(line.cableMeters, 0)} м` },
              { label: 'Модулей DIN', value: String(line.modules) },
            ]}
            norm={line.normRefs.map((n) => <NormChip key={n.anchor} label={n.label} anchor={n.anchor} onOpen={onOpenNorm} />)}
          />
          <WarningList items={line.warnings} />
          <ToEstimateButton className="w-full" title={`Смета: ${preset.title}`} getRows={() => rowsFromLine({
            title: preset.title, cableBrand: line.cableBrand, cableMeters: line.cableMeters,
            breakerLabel: line.rcbo ? null : line.breakerA ? `${line.curve}${line.breakerA}${line.breakerPoles === 3 ? ' 3P' : ''}` : null,
            rcdLabel: line.rcdMa ? `${line.rcbo ? 'Дифавтомат' : 'УЗО'} ${line.rcdMa} мА тип ${line.rcdType}` : null,
            ...lineMaterialPrices(line.sectionMm2, preset.phases, line.rcbo, !!line.rcdMa, CABLE_PRICE_PER_M, DEVICE_PRICES),
          }, regionK, overrides)} />
        </>
      ) : null}
      <Disclaimer />
    </div>
  );
}
