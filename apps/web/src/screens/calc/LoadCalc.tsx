/** «Нагрузка линии»: список потребителей → Σ кВт → ток → сечение и автомат (calcLoad). */
import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { BOARD_GROUP_PRESETS, CABLE_PRICE_PER_M, DEVICE_PRICES } from '@montazh/norms-data/board';
import { ToEstimateButton } from '@/components/ToEstimateButton';
import { lineMaterialPrices, rowsFromLine } from '@/features/estimate/model';
import { useOverrides, useRegionK } from '@/stores/estimate';
import { cableBrandLabel } from '@montazh/norms-data/cableBrands';
import { INSTALLATION_OPTIONS, type InstallationColumn } from '@montazh/calc-core/cable';
import { calcLoad, type LoadItem } from '@montazh/calc-core/load';
import { fmt } from '@montazh/calc-core/common';
import { Button } from '@/components/ui/button';
import {
  CalcField, Disclaimer, NormChip, NumInput, ResultPanel, SegGroup, SelectInput, SolutionSteps, WarningList,
} from '@/components/calc-kit/kit';
import { parseNum } from '@/lib/utils';
import type { CalcProps } from './calcs';

interface Row { key: number; title: string; powerKw: string; qty: string }

const LIBRARY = BOARD_GROUP_PRESETS.filter((p) => p.phases === 1 && p.id !== 'other');

export function LoadCalc({ onOpenNorm }: CalcProps) {
  const [rows, setRows] = useState<Row[]>([
    { key: 1, title: 'Стиральная машина', powerKw: '2,5', qty: '1' },
    { key: 2, title: 'Посудомоечная машина', powerKw: '2,2', qty: '1' },
  ]);
  const [demand, setDemand] = useState('0,8');
  const [phasesStr, setPhasesStr] = useState<'1' | '3'>('1');
  const [cosPhi, setCosPhi] = useState('0,95');
  const [installId, setInstallId] = useState('wire-one-three-tube');
  const [libId, setLibId] = useState(LIBRARY[0]!.id);
  const [lengthM, setLengthM] = useState('15');
  const regionK = useRegionK();
  const overrides = useOverrides();
  const install = INSTALLATION_OPTIONS.find((o) => o.id === installId) ?? INSTALLATION_OPTIONS[0]!;
  const phases = phasesStr === '3' ? 3 : 1;

  const result = useMemo(() => {
    const items: LoadItem[] = rows.map((r) => ({ title: r.title, powerKw: parseNum(r.powerKw), qty: parseNum(r.qty, 1) }));
    return calcLoad({
      items,
      demandFactor: parseNum(demand, 1),
      phases,
      cosPhi: Math.min(1, Math.max(0.5, parseNum(cosPhi, 0.95))),
      line: { material: 'cu', kind: install.kind, column: install.column as InstallationColumn, ambientC: 25, bundleCount: 1 },
    });
  }, [rows, demand, phases, cosPhi, install]);

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = () => {
    const p = LIBRARY.find((x) => x.id === libId);
    setRows((rs) => [...rs, { key: Date.now(), title: p?.title ?? 'Прибор', powerKw: String(p?.powerKw ?? 1).replace('.', ','), qty: '1' }]);
  };
  const c = result.cable;
  const verdict = c.sectionMm2
    ? `${cableBrandLabel('cu', phases, c.sectionMm2)}${c.breakerA ? ` · автомат ${c.breakerA} А` : ''}`
    : 'Сечение по таблице не подобрано — разделите нагрузку на несколько линий';

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.key} className="grid grid-cols-[1fr_88px_64px_44px] items-end gap-2">
            <CalcField label="Потребитель"><input className="h-12 w-full rounded-md border bg-background px-3" value={r.title} onChange={(e) => update(r.key, { title: e.target.value })} /></CalcField>
            <CalcField label="кВт"><NumInput value={r.powerKw} onChange={(v) => update(r.key, { powerKw: v })} /></CalcField>
            <CalcField label="Шт."><NumInput value={r.qty} onChange={(v) => update(r.key, { qty: v })} /></CalcField>
            <Button variant="ghost" size="icon" aria-label="Удалить" className="h-12 w-11" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="flex gap-2">
          <SelectInput className="flex-1" value={libId} onChange={setLibId} options={LIBRARY.map((p) => ({ value: p.id, label: `${p.title} · ${fmt(p.powerKw, 1)} кВт` }))} />
          <Button onClick={add} className="shrink-0"><Plus className="h-4 w-4" />Добавить</Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <CalcField label="Сеть"><SegGroup options={[{ value: '1', label: '1 ф' }, { value: '3', label: '3 ф' }]} value={phasesStr} onChange={setPhasesStr} /></CalcField>
        <CalcField label="Способ прокладки"><SelectInput value={installId} onChange={setInstallId} options={INSTALLATION_OPTIONS.map((o) => ({ value: o.id, label: o.label }))} /></CalcField>
        <CalcField label="Коэффициент одновременности" hint="0…1"><NumInput value={demand} onChange={setDemand} /></CalcField>
        <CalcField label="cos φ"><NumInput value={cosPhi} onChange={setCosPhi} /></CalcField>
        <CalcField label="Длина линии" hint="для сметы"><NumInput value={lengthM} onChange={setLengthM} unit="м" /></CalcField>
      </div>
      <ResultPanel
        status={c.status}
        verdict={verdict}
        rows={[
          { label: 'Установленная мощность', value: `${fmt(result.installedKw)} кВт` },
          { label: 'Расчётная мощность', value: `${fmt(result.designKw)} кВт` },
          { label: 'Расчётный ток I_B', value: `${fmt(result.ib)} А` },
          { label: 'I_Z с поправками', value: c.izCorrected ? `${fmt(c.izCorrected)} А` : '—' },
        ]}
        norm={<NormChip label={c.tableRef.label} anchor={c.tableRef.anchor} onOpen={onOpenNorm} />}
      />
      <WarningList items={c.warnings} />
      {c.sectionMm2 ? (
        <ToEstimateButton className="w-full" title="Смета: линия" getRows={() => rowsFromLine({
          title: rows.map((r) => r.title).join(', '), cableBrand: cableBrandLabel('cu', phases, c.sectionMm2!),
          cableMeters: parseNum(lengthM, 15) * 1.15, breakerLabel: c.breakerA ? `${c.breakerA} А` : null, rcdLabel: null,
          ...lineMaterialPrices(c.sectionMm2, phases, false, false, CABLE_PRICE_PER_M, DEVICE_PRICES),
        }, regionK, overrides)} />
      ) : null}
      <SolutionSteps steps={c.steps} />
      <Disclaimer />
    </div>
  );
}
