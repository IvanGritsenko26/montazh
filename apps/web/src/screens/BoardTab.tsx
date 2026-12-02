
// ============================================================
//  КОНСТРУКТОР ЩИТА «АВТОРЕЖИМ» — 8-й калькулятор МОНТАЖ.
//  Встроен по итогам конкурентного анализа (MyFuseBox: авторежим +
//  DIN-раскладка + закупочный список с ценами и PDF) и переработан:
//  − расчёт на нашем ядре ПУЭ/ГОСТ (кабель 1.3.6, координация 433.1,
//    УЗО 7.1.48/79/82/84, утечка 7.1.83, СП 256 п. 12.3 — пол сечения);
//  − дифавтоматы (АВДТ) с экономией модулей DIN;
//  − балансировка фаз при 3ф вводе;
//  − смета в двух уровнях цен + экспорт PDF (печать), CSV и буфер обмена;
//  − проект сохраняется в localStorage — работает офлайн вместе с PWA.
// ============================================================

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, FileDown, Plus, Printer, Trash2, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { track } from '@/lib/track'
import { cn } from '@/lib/utils'
import {
  BOARD_GROUP_PRESETS, PRICE_TIER_LABEL, type PriceTier,
} from '@montazh/norms-data/board'
import {
  planBoard, bomRowTotal,
  type BoardGroupInput, type BoardResult, type RcdMode,
} from '@montazh/calc-core/board'
import { fmt } from '@montazh/calc-core/common'

/* ---------- Утилиты ---------- */

const money = (v: number): string => new Intl.NumberFormat('ru-RU').format(Math.round(v)) + ' ₽'
const rangeStr = (r: [number, number]): string =>
  r[0] === r[1] ? money(r[0]) : `${money(r[0])} — ${money(r[1])}`

const STORAGE_KEY = 'montazh-board-v1'

export interface StoredBoard {
  groups: BoardGroupInput[]
  inputPhases: '1' | '3'
  supplyKw: string
  fireRcd: boolean
  tier: PriceTier
}

let uid = 0
function newRow(presetId: string): BoardGroupInput {
  const p = BOARD_GROUP_PRESETS.find((x) => x.id === presetId) ?? BOARD_GROUP_PRESETS[0]
  uid += 1
  return {
    id: `g${uid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    presetId: p.id,
    count: 1,
    powerKw: p.powerKw,
    lengthM: 15,
    phases: p.phases,
    cosPhi: p.cosPhi,
    wet: Boolean(p.wet),
    motor: Boolean(p.motor),
    rcdMode: 'auto',
    rcbo: false,
  }
}

function applyPreset(row: BoardGroupInput, presetId: string): BoardGroupInput {
  const p = BOARD_GROUP_PRESETS.find((x) => x.id === presetId) ?? BOARD_GROUP_PRESETS[0]
  return { ...row, presetId: p.id, powerKw: p.powerKw, phases: p.phases, cosPhi: p.cosPhi, wet: Boolean(p.wet), motor: Boolean(p.motor) }
}

/** Загрузка проекта из localStorage (офлайн-устойчивость). */
function loadStored(): StoredBoard | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredBoard
    if (!Array.isArray(parsed.groups) || parsed.groups.length === 0) return null
    return parsed
  } catch {
    return null
  }
}

/* ---------- Мини-примитивы ввода ---------- */

function Seg<T extends string>({ label, hint, options, value, onChange }: {
  label: string
  hint?: string
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              'h-9 px-2.5 rounded-lg border text-[13px] font-medium transition-colors',
              value === o.value ? 'bg-brand text-brand-foreground border-brand' : 'bg-background border-border hover:bg-muted',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="text-[11px] text-muted-foreground leading-4">{hint}</p>}
    </div>
  )
}

function NumField({ label, value, onChange, hint, unit, placeholder }: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: string
  unit?: string
  placeholder?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="relative">
        <Input
          inputMode="decimal"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 text-base font-semibold"
        />
        {unit && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>}
      </div>
      {hint && <p className="text-[11px] text-muted-foreground leading-4">{hint}</p>}
    </div>
  )
}

function SelField<T extends string>({ label, value, onChange, options, hint }: {
  label: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  hint?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {hint && <p className="text-[11px] text-muted-foreground leading-4">{hint}</p>}
    </div>
  )
}

const STATUS_META = {
  ok: { label: 'Норма', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200', dot: 'bg-emerald-500' },
  warning: { label: 'Внимание', cls: 'text-amber-700 bg-amber-50 border-amber-200', dot: 'bg-amber-500' },
  danger: { label: 'Не проходит', cls: 'text-red-700 bg-red-50 border-red-200', dot: 'bg-red-500' },
} as const

function StatusPill({ status, text }: { status: 'ok' | 'warning' | 'danger'; text?: string }) {
  const m = STATUS_META[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold', m.cls)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', m.dot)} />
      {text ?? m.label}
    </span>
  )
}

function Warnings({ items }: { items: string[] }) {
  if (items.length === 0) return null
  return (
    <ul className="space-y-1.5">
      {items.map((w, i) => (
        <li key={i} className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
          ⚠ {w}
        </li>
      ))}
    </ul>
  )
}

/* ---------- SVG: раскладка DIN-рейки ---------- */

const M_W = 24
const M_H = 92

type DinCell = { kind: 'in' | 'fire' | 'rcd' | 'breaker' | 'rcbo' | 'reserve'; label?: string; color: string }

function DinLayout({ res }: { res: BoardResult }) {
  const perRow = res.boxModules ?? 24
  const cells: DinCell[] = []

  if (res.recommendedInA !== null) {
    for (let i = 0; i < res.inputBreakerPoles; i++) {
      cells.push({ kind: 'in', label: i === 0 ? `${res.recommendedInA}А` : undefined, color: '#8a5c05' })
    }
  }
  if (res.fireRcdMa !== null && res.fireRcdPoles !== null) {
    for (let i = 0; i < res.fireRcdPoles; i++) {
      cells.push({ kind: 'fire', label: i === 0 ? `${res.fireRcdMa}` : undefined, color: '#c98a12' })
    }
  }
  for (const l of res.lines) {
    if (l.rcbo) {
      for (let i = 0; i < l.modules; i++) {
        cells.push({ kind: 'rcbo', label: i === 0 ? `Д${l.breakerA ?? '—'}·${l.rcdMa}` : undefined, color: '#d4760f' })
      }
      continue
    }
    if (l.rcdPoles !== null) {
      for (let i = 0; i < l.rcdPoles; i++) {
        cells.push({ kind: 'rcd', label: i === 0 ? `${l.rcdMa}` : undefined, color: '#e09a1f' })
      }
    }
    for (let i = 0; i < l.breakerPoles; i++) {
      cells.push({ kind: 'breaker', label: i === 0 ? `${l.breakerA ?? '—'}${l.curve}` : undefined, color: '#3a2a12' })
    }
  }
  const rows: DinCell[][] = []
  for (let i = 0; i < cells.length; i += perRow) rows.push(cells.slice(i, i + perRow))
  for (let i = 0; i < res.modulesReserve; i++) {
    const ri = Math.floor((cells.length + i) / perRow)
    while (rows.length <= ri) rows.push([])
    rows[ri].push({ kind: 'reserve', color: 'transparent' })
  }

  const w = perRow * (M_W + 2)
  const h = rows.length * (M_H + 8) + 4

  return (
    <div className="overflow-x-auto rounded-xl border bg-[#1c130a] p-4">
      <svg viewBox={`0 0 ${w} ${h}`} style={{ minWidth: Math.min(w, 640), width: '100%', maxWidth: w }} role="img" aria-label="Раскладка щита по DIN-рейке">
        {rows.map((row, ri) => (
          <g key={ri} transform={`translate(0, ${ri * (M_H + 8) + 4})`}>
            <rect x={2} y={0} width={w - 4} height={M_H} fill="none" stroke="rgba(255,176,46,0.25)" strokeWidth="1" rx="4" />
            <rect x={2} y={M_H - 5} width={w - 4} height={3} fill="rgba(255,176,46,0.35)" />
            {row.map((c, ci) => {
              const x = 4 + ci * (M_W + 2)
              const fill = c.kind === 'reserve' ? 'none' : c.color
              return (
                <g key={ci}>
                  <rect x={x} y={4} width={M_W - 2} height={M_H - 12} fill={fill} stroke={c.kind === 'reserve' ? 'rgba(179,163,146,0.4)' : 'rgba(246,239,229,0.35)'} strokeWidth="1" rx="2" strokeDasharray={c.kind === 'reserve' ? '3 3' : undefined} />
                  <rect x={x} y={4} width={M_W - 2} height={6} fill={c.kind === 'reserve' ? 'none' : 'rgba(246,239,229,0.25)'} />
                  {c.label ? (
                    <text
                      x={x + M_W / 2 - 1} y={M_H - 16}
                      transform={`rotate(-90 ${x + M_W / 2 - 1} ${M_H - 16})`}
                      fontSize="11" fontFamily="monospace" fill="#f6efe5" textAnchor="start"
                    >
                      {c.label}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </g>
        ))}
      </svg>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: '#8a5c05' }} />Вводной автомат</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: '#c98a12' }} />Противопожарное УЗО 300 мА</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: '#e09a1f' }} />УЗО группы (мА)</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: '#d4760f' }} />Дифавтомат (А+УЗО в одном)</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: '#3a2a12' }} />Автомат группы (А + кривая)</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm border border-dashed border-muted-foreground" />Резерв {res.modulesReserve} мод.</span>
      </div>
    </div>
  )
}

/* ---------- SVG: однолинейная схема ---------- */

function SingleLine({ res }: { res: BoardResult }) {
  const W = 760
  const busY0 = 118
  const busGap = 22
  const busCount = res.phaseCurrents.length || 1
  const rowH = 44
  const H = busY0 + (busCount - 1) * busGap + 30 + res.lines.length * rowH + 30
  const phaseOf = (phase: string): number => Math.max(0, ['L1', 'L2', 'L3'].indexOf(phase))
  const busY = (phase: string): number => phase === '3ф' ? busY0 : busY0 + phaseOf(phase) * busGap
  const busColor = (phase: string): string =>
    phase === 'L1' ? '#e8b13a' : phase === 'L2' ? '#f6efe5' : phase === 'L3' ? '#c98a12' : '#f6efe5'

  return (
    <div className="overflow-x-auto rounded-xl border bg-[#1c130a] p-4">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 640, width: '100%' }} role="img" aria-label="Однолинейная схема щита">
        {/* Ввод */}
        <text x={4} y={22} fontSize="11" fontFamily="monospace" fill="#b3a392">{res.inputPhases === 3 ? 'Ввод 3ф ~400 В' : 'Ввод 1ф ~230 В'}</text>
        <line x1={4} y1={40} x2={86} y2={40} stroke="#b3a392" strokeWidth="2" />
        {/* Вводной автомат */}
        {res.recommendedInA !== null ? (
          <g>
            <rect x={86} y={22} width={30} height={44} fill="#8a5c05" stroke="rgba(246,239,229,0.5)" rx="2" />
            <text x={101} y={80} fontSize="10" fontFamily="monospace" fill="#f6efe5" textAnchor="middle">QF0 {res.recommendedInA}А</text>
            <line x1={116} y1={40} x2={res.fireRcdMa !== null ? 156 : 210} y2={40} stroke="#b3a392" strokeWidth="2" />
          </g>
        ) : (
          <line x1={4} y1={40} x2={210} y2={40} stroke="#b3a392" strokeWidth="2" />
        )}
        {/* Противопожарное УЗО */}
        {res.fireRcdMa !== null && res.fireRcdPoles !== null ? (
          <g>
            <rect x={156} y={22} width={40} height={44} fill="#c98a12" stroke="rgba(246,239,229,0.5)" rx="2" />
            <text x={176} y={80} fontSize="10" fontFamily="monospace" fill="#f6efe5" textAnchor="middle">QD0 {res.fireRcdMa}мА S</text>
            <line x1={196} y1={40} x2={210} y2={40} stroke="#b3a392" strokeWidth="2" />
          </g>
        ) : null}
        {/* Шины */}
        {Array.from({ length: busCount }).map((_, bi) => {
          const y = busY0 + bi * busGap
          const label = res.inputPhases === 3 ? `L${bi + 1}` : 'L·N'
          return (
            <g key={bi}>
              <line x1={210} y1={40} x2={210} y2={y} stroke="#b3a392" strokeWidth="2" />
              <line x1={210} y1={y} x2={W - 8} y2={y} stroke={busColor(res.inputPhases === 3 ? `L${bi + 1}` : 'L')} strokeWidth="3" />
              <text x={W - 6} y={y - 5} fontSize="10" fontFamily="monospace" fill="#b3a392" textAnchor="end">{label}</text>
            </g>
          )
        })}
        {/* Линии */}
        {res.lines.map((l, i) => {
          const y = busY0 + (busCount - 1) * busGap + 30 + i * rowH
          const bx = 150
          const rx = 290
          return (
            <g key={`${l.groupId}-${i}`}>
              <line x1={bx} y1={busY(l.phase)} x2={bx} y2={y + 13} stroke="rgba(179,163,146,0.7)" strokeWidth="1.5" />
              <line x1={bx} y1={y + 13} x2={W - 8} y2={y + 13} stroke="rgba(179,163,146,0.5)" strokeWidth="1.5" />
              {l.rcbo ? (
                <g>
                  <rect x={bx} y={y} width={44} height={26} fill="#d4760f" stroke="rgba(246,239,229,0.5)" rx="2" />
                  <text x={bx + 22} y={y + 17} fontSize="9" fontFamily="monospace" fill="#140d07" textAnchor="middle">{l.breakerA ?? '—'}{l.curve}·{l.rcdMa}мА</text>
                  <text x={bx - 8} y={y + 17} fontSize="9" fontFamily="monospace" fill="#b3a392" textAnchor="end">QD{i + 1}</text>
                </g>
              ) : (
                <g>
                  <rect x={bx} y={y} width={26} height={26} fill="#3a2a12" stroke="rgba(246,239,229,0.5)" rx="2" />
                  <text x={bx + 13} y={y + 17} fontSize="9" fontFamily="monospace" fill="#f6efe5" textAnchor="middle">{l.breakerA ?? '—'}{l.curve}</text>
                  <text x={bx - 8} y={y + 17} fontSize="9" fontFamily="monospace" fill="#b3a392" textAnchor="end">QF{i + 1}</text>
                  <line x1={bx + 26} y1={y + 13} x2={l.rcdMa !== null ? rx : W - 8} y2={y + 13} stroke="rgba(179,163,146,0.5)" strokeWidth="1.5" />
                  {l.rcdMa !== null ? (
                    <g>
                      <rect x={rx} y={y} width={34} height={26} fill="#e09a1f" stroke="rgba(246,239,229,0.5)" rx="2" />
                      <text x={rx + 17} y={y + 17} fontSize="9" fontFamily="monospace" fill="#140d07" textAnchor="middle">{l.rcdMa}мА</text>
                      <text x={rx - 8} y={y + 17} fontSize="9" fontFamily="monospace" fill="#b3a392" textAnchor="end">QD{i + 1}</text>
                      <line x1={rx + 34} y1={y + 13} x2={W - 8} y2={y + 13} stroke="rgba(179,163,146,0.5)" strokeWidth="1.5" />
                    </g>
                  ) : null}
                </g>
              )}
              {/* Подпись нагрузки */}
              <text x={bx + (l.rcbo ? 54 : l.rcdMa !== null ? 74 : 36)} y={y + 34} fontSize="10" fontFamily="monospace" fill="#b3a392">
                {l.title} · {l.cableBrand} · {l.cableMeters} м
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/* ---------- Печатная форма (PDF через печать) ---------- */

function PrintSheet({ res, tier, onClose }: { res: BoardResult; tier: PriceTier; onClose: () => void }) {
  const today = new Date().toLocaleDateString('ru-RU')
  return createPortal(
    <div className="doc-print-portal fixed inset-0 z-[100] overflow-y-auto bg-slate-900/80 p-4 sm:p-8 print:static print:bg-white print:p-0">
      <div className="doc-print-actions mx-auto mb-4 flex max-w-3xl items-center justify-between gap-3 print:hidden">
        <Button className="h-11" onClick={() => window.print()}>Печать / Сохранить PDF</Button>
        <Button variant="secondary" className="h-11" onClick={onClose}>Отменить</Button>
      </div>
      <div className="mx-auto max-w-3xl bg-white p-8 text-[12.5px] leading-relaxed text-slate-900 shadow-2xl print:p-0 print:shadow-none">
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Спецификация закупки электрощита</h1>
        <p style={{ margin: '2px 0 14px', color: '#475569' }}>
          Спецификация электрощита · {today} · уровень цен: {PRICE_TIER_LABEL[tier]}
        </p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
          <thead>
            <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Наименование</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Кол-во</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Ед.</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Цена за ед., ₽</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Сумма, ₽</th>
            </tr>
          </thead>
          <tbody>
            {res.bom.map((row) => {
              const t = bomRowTotal(row)
              return (
                <tr key={row.key}>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{row.name}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px', textAlign: 'right' }}>{row.qty}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{row.unit}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px', textAlign: 'right' }}>{rangeStr(row.unitRange)}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px', textAlign: 'right' }}>{rangeStr(t)}</td>
                </tr>
              )
            })}
            <tr style={{ fontWeight: 700, background: '#fff7ed' }}>
              <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }} colSpan={4}>ИТОГО</td>
              <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px', textAlign: 'right' }}>{rangeStr([res.priceMin, res.priceMax])}</td>
            </tr>
          </tbody>
        </table>
        <p style={{ marginTop: 10, color: '#475569', fontSize: 11 }}>
          Цены — ориентировочные диапазоны рынка РФ, без учёта доставки и скидок; перед закупкой сверьте с прайсом поставщика.
          Кабель указан с запасом 15 % на разделку.
        </p>
        <h2 style={{ fontSize: 14, fontWeight: 700, margin: '16px 0 6px' }}>Состав линий</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>№</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Группа</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Фаза</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>кВт</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Кабель</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Автомат</th>
              <th style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>Дифзащита</th>
            </tr>
          </thead>
          <tbody>
            {res.lines.map((l, i) => (
              <tr key={`${l.groupId}-${i}`}>
                <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{i + 1}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{l.title}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{l.phase}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{fmt(l.powerKw, 1)}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{l.cableBrand} · {l.cableMeters} м</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{l.rcbo ? `АВДТ ${l.breakerA ?? '—'} А` : (l.breakerA !== null ? `${l.breakerA} А ${l.curve}` : '—')}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '5px 7px' }}>{l.rcdMa !== null ? `${l.rcdMa} мА тип ${l.rcdType}${l.rcbo ? ' (дифавтомат)' : ''}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ marginTop: 12, color: '#475569', fontSize: 11 }}>
          Защита и кабель подобраны по ПУЭ 7 изд. (табл. 1.3.6), ГОСТ Р 50571.4.43-2012 п. 433.1,
          УЗО — по ПУЭ 7.1.48/7.1.79/7.1.82/7.1.84, минимальные сечения — СП 256.1325800.2016 п. 12.3.
          Спецификация предварительная: перед монтажом сверьте состав с проектом и фактическими нагрузками.
        </p>
      </div>
    </div>,
    document.body,
  )
}

/* ---------- Главный компонент ---------- */

export interface BoardTabProps {
  /** Начальное состояние (открытие сохранённого щита); без него — последний черновик из localStorage */
  initial?: StoredBoard
  /** Сообщает наружу текущее состояние и результат (сохранение, паспорт, смета) */
  onStateChange?: (state: StoredBoard, res: BoardResult | null) => void
}

export function BoardTab({ initial, onStateChange }: BoardTabProps = {}) {
  const stored = useMemo(() => initial ?? loadStored(), [initial])
  const [groups, setGroups] = useState<BoardGroupInput[]>(() =>
    stored?.groups ?? [newRow('sockets'), newRow('light'), newRow('hob')],
  )
  const [inputPhases, setInputPhases] = useState<'1' | '3'>(stored?.inputPhases ?? '1')
  const [supplyKw, setSupplyKw] = useState(stored?.supplyKw ?? '')
  const [fireRcd, setFireRcd] = useState(stored?.fireRcd ?? true)
  const [tier, setTier] = useState<PriceTier>(stored?.tier ?? 'budget')
  const [newPreset, setNewPreset] = useState(BOARD_GROUP_PRESETS[0].id)
  const [scheme, setScheme] = useState<'din' | 'sld'>('din')
  const [printing, setPrinting] = useState(false)
  const [copied, setCopied] = useState(false)

  const patch = (id: string, part: Partial<BoardGroupInput>) =>
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...part } : g)))

  const res = useMemo(() => {
    try {
      return planBoard({
        groups,
        inputPhases: inputPhases === '3' ? 3 : 1,
        supplyKw: supplyKw.trim() === '' ? null : Math.max(0, Number(supplyKw.replace(',', '.')) || 0),
        fireRcd,
        priceTier: tier,
      })
    } catch {
      return null
    }
  }, [groups, inputPhases, supplyKw, fireRcd, tier])

  // Сохраняем проект офлайн (localStorage) — продолжить с того же места
  useEffect(() => {
    if (typeof window === 'undefined' || initial) return
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ groups, inputPhases, supplyKw, fireRcd, tier } satisfies StoredBoard),
      )
    } catch {
      /* переполнение квоты игнорируем */
    }
  }, [groups, inputPhases, supplyKw, fireRcd, tier, initial])

  useEffect(() => {
    onStateChange?.({ groups, inputPhases, supplyKw, fireRcd, tier }, res)
  }, [groups, inputPhases, supplyKw, fireRcd, tier, res, onStateChange])

  const downloadCsv = () => {
    if (!res) return
    track('calc_run', '/board/export/csv')
    const esc = (s: string): string => `"${s.replace(/"/g, '""')}"`
    const head = '№;Наименование;Кол-во;Ед.;Цена от, ₽;Цена до, ₽;Сумма от, ₽;Сумма до, ₽'
    const rows = res.bom.map((r, i) => {
      const t = bomRowTotal(r)
      return [i + 1, esc(r.name), r.qty, r.unit, r.unitRange[0], r.unitRange[1], t[0], t[1]].join(';')
    })
    const total = `;ИТОГО;;;;;${res.priceMin};${res.priceMax}`
    const csv = '\uFEFF' + [head, ...rows, total].join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'montazh-shit-specifikaciya.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const copyList = async () => {
    if (!res) return
    const lines = res.bom.map((r) => {
      const t = bomRowTotal(r)
      return `• ${r.name} — ${r.qty} ${r.unit} · ${rangeStr(t)}`
    })
    const text = [
      'Спецификация закупки электрощита',
      `Уровень цен: ${PRICE_TIER_LABEL[tier]}`,
      '',
      ...lines,
      '',
      `ИТОГО: ${rangeStr([res.priceMin, res.priceMax])}`,
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      track('calc_run', '/board/export/clipboard')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* буфер недоступен (http/старый браузер) — пользователь может выделить таблицу вручную */
    }
  }

  const lineWarnings = res
    ? res.lines.flatMap((l) => l.warnings.map((w) => `${l.title}: ${w}`))
    : []

  const allNormRefs = useMemo(() => {
    if (!res) return []
    const seen = new Set<string>()
    const out: { label: string; anchor: string }[] = []
    for (const l of res.lines) {
      for (const n of l.normRefs) {
        if (!seen.has(n.label)) { seen.add(n.label); out.push(n) }
      }
    }
    return out
  }, [res])

  return (
    <div className="space-y-4">
      {printing && res ? <PrintSheet res={res} tier={tier} onClose={() => setPrinting(false)} /> : null}

      {/* ===== Состав щита ===== */}
      <div className="space-y-3">
        {groups.map((g) => {
          const preset = BOARD_GROUP_PRESETS.find((p) => p.id === g.presetId)
          return (
            <div key={g.id} className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold leading-tight">{preset?.title}</h4>
                  {preset?.note ? <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{preset.note}</p> : null}
                </div>
                <button
                  type="button"
                  aria-label="Удалить группу"
                  onClick={() => setGroups((gs) => gs.filter((x) => x.id !== g.id))}
                  className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <SelField
                  label="Тип группы"
                  value={g.presetId}
                  onChange={(v) => setGroups((gs) => gs.map((x) => (x.id === g.id ? applyPreset(x, v) : x)))}
                  options={BOARD_GROUP_PRESETS.map((p) => ({ value: p.id, label: p.title }))}
                />
                <NumField label="Мощность линии" unit="кВт" value={String(g.powerKw)} onChange={(v) => patch(g.id, { powerKw: Number(v.replace(',', '.')) || 0 })} />
                <NumField label="Длина линии" unit="м" value={String(g.lengthM)} onChange={(v) => patch(g.id, { lengthM: Number(v.replace(',', '.')) || 0 })} hint="для проверки утечки" />
                <NumField label="Линий в группе" value={String(g.count)} onChange={(v) => patch(g.id, { count: Math.max(1, Math.round(Number(v)) || 1) })} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                <Seg label="Сеть группы" options={[{ value: '1', label: '1 ф' }, { value: '3', label: '3 ф' }]} value={g.phases === 3 ? '3' : '1'} onChange={(v) => patch(g.id, { phases: v === '3' ? 3 : 1 })} />
                <Seg label="Влажное помещение" options={[{ value: 'no', label: 'Нет' }, { value: 'yes', label: 'Да' }]} value={g.wet ? 'yes' : 'no'} onChange={(v) => patch(g.id, { wet: v === 'yes' })} />
                <Seg label="Двигатель/сварка" options={[{ value: 'no', label: 'Нет' }, { value: 'yes', label: 'Да' }]} value={g.motor ? 'yes' : 'no'} onChange={(v) => patch(g.id, { motor: v === 'yes' })} />
                <Seg label="УЗО" options={[{ value: 'auto', label: 'По норме' }, { value: 'yes', label: 'Ставить' }, { value: 'no', label: 'Без' }]} value={g.rcdMode} onChange={(v) => patch(g.id, { rcdMode: v as RcdMode })} />
                <Seg
                  label="Исполнение"
                  options={[{ value: 'pair', label: 'Автомат + УЗО' }, { value: 'rcbo', label: 'Дифавтомат' }]}
                  value={g.rcbo ? 'rcbo' : 'pair'}
                  onChange={(v) => patch(g.id, { rcbo: v === 'rcbo' })}
                  hint={g.rcbo ? 'экономит модули DIN' : undefined}
                />
              </div>
            </div>
          )
        })}
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <SelField label="Добавить группу" value={newPreset} onChange={setNewPreset} options={BOARD_GROUP_PRESETS.map((p) => ({ value: p.id, label: p.title }))} />
          </div>
          <Button type="button" className="h-11 shrink-0" onClick={() => { setGroups((gs) => [...gs, newRow(newPreset)]); track('calc_run', '/board/add-group') }}>
            <Plus className="mr-1 h-4 w-4" />
            Добавить
          </Button>
        </div>
      </div>

      {/* ===== Ввод и параметры ===== */}
      <div className="rounded-xl border bg-card p-4">
        <h4 className="mb-3 text-sm font-bold">Ввод щита и смета</h4>
        <div className="grid gap-3 sm:grid-cols-3">
          <Seg label="Ввод" options={[{ value: '1', label: '1 ф · 230 В' }, { value: '3', label: '3 ф · 400 В' }]} value={inputPhases} onChange={setInputPhases} />
          <NumField label="Выделенная мощность" unit="кВт" placeholder="—" value={supplyKw} onChange={setSupplyKw} hint="если известна — ограничим вводной" />
          <Seg label="Уровень цен закупки" options={[{ value: 'budget', label: 'Эконом' }, { value: 'premium', label: 'Премиум' }]} value={tier} onChange={setTier} />
        </div>
        <div className="mt-3">
          <Seg
            label="Противопожарное УЗО 300 мА на вводе (ПУЭ 7.1.84)"
            options={[{ value: 'off', label: 'Не ставить' }, { value: 'on', label: 'Ставить (S, селективное)' }]}
            value={fireRcd ? 'on' : 'off'}
            onChange={(v) => setFireRcd(v === 'on')}
          />
        </div>
      </div>

      {/* ===== Результат ===== */}
      {res ? (
        <>
          <div className="rounded-xl border p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-brand" />
                <div>
                  <p className="text-sm font-bold">
                    {res.lines.length === 0
                      ? 'Добавьте группы нагрузки'
                      : `Щит: ${res.modulesUsed} модулей + резерв ${res.modulesReserve} → бокс ${res.boxModules ?? '—'}M`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {res.lines.length > 0
                      ? `Нагрузка ${fmt(res.totalKw, 1)} кВт · вводной ${res.recommendedInA !== null ? `${res.inputBreakerPoles}P ${res.recommendedInA} А` : '—'}`
                      : 'сборка по нормам ПУЭ 7 / ГОСТ'}
                  </p>
                </div>
              </div>
              <StatusPill status={res.status} />
            </div>
            {inputPhases === '3' && res.phaseCurrents.length > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {res.phaseCurrents.map((p) => (
                  <div key={p.phase} className="rounded-lg border bg-muted/40 px-3 py-2 text-center">
                    <p className="text-[11px] text-muted-foreground">{p.phase}</p>
                    <p className="text-base font-bold">{fmt(p.ib, 1)} <span className="text-xs font-medium text-muted-foreground">А</span></p>
                  </div>
                ))}
              </div>
            ) : null}
            {allNormRefs.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {allNormRefs.map((n) => (
                  <Badge key={n.label} variant="outline" className="text-[10px] border-brand/40 text-brand">{n.label}</Badge>
                ))}
              </div>
            ) : null}
          </div>
          <Warnings items={[...res.warnings, ...lineWarnings]} />

          {/* Сводная таблица линий */}
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="bg-muted/30 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-2 font-medium">№</th>
                  <th className="px-3 py-2 font-medium">Группа</th>
                  <th className="px-3 py-2 font-medium">Ф</th>
                  <th className="px-3 py-2 font-medium">кВт</th>
                  <th className="px-3 py-2 font-medium">Кабель</th>
                  <th className="px-3 py-2 font-medium">Автомат</th>
                  <th className="px-3 py-2 font-medium">Дифзащита</th>
                  <th className="px-3 py-2 font-medium">Утечка</th>
                </tr>
              </thead>
              <tbody>
                {res.lines.map((l, i) => (
                  <tr key={`${l.groupId}-${i}`} className="border-t">
                    <td className="px-3 py-1.5 font-mono text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-1.5 font-medium">{l.title}</td>
                    <td className="px-3 py-1.5 font-mono">{l.phase}</td>
                    <td className="px-3 py-1.5 font-mono">{fmt(l.powerKw, 1)}</td>
                    <td className="px-3 py-1.5 font-mono">{l.cableBrand} · {l.cableMeters} м</td>
                    <td className="px-3 py-1.5 font-mono">{l.rcbo ? `АВДТ ${l.breakerA ?? '—'}А` : (l.breakerA !== null ? `${l.breakerA} А ${l.curve}` : '—')}</td>
                    <td className="px-3 py-1.5 font-mono">{l.rcdMa !== null ? `${l.rcdMa} мА${l.rcbo ? ' (АВДТ)' : ` тип ${l.rcdType}`}` : '—'}</td>
                    <td className={cn('px-3 py-1.5 font-mono', l.leakageOk === false && 'text-amber-600')}>
                      {l.leakageMa !== null ? `${fmt(l.leakageMa)} мА${l.leakageOk === false ? ' ✗' : ' ✓'}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Схемы */}
          <div className="space-y-3">
            <Seg
              label="Схема щита"
              options={[{ value: 'din', label: 'Раскладка DIN' }, { value: 'sld', label: 'Однолинейная схема' }]}
              value={scheme}
              onChange={setScheme}
            />
            {scheme === 'din' ? <DinLayout res={res} /> : <SingleLine res={res} />}
          </div>

          {/* Спецификация закупки */}
          <div className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <div>
                <h4 className="text-sm font-bold">Спецификация закупки</h4>
                <p className="text-[11.5px] text-muted-foreground">{PRICE_TIER_LABEL[tier]} · рынок РФ, ориентир</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" className="h-9" onClick={copyList}>
                  {copied ? <Check className="mr-1 h-4 w-4 text-emerald-600" /> : <Copy className="mr-1 h-4 w-4" />}
                  {copied ? 'Скопировано' : 'В буфер'}
                </Button>
                <Button type="button" variant="secondary" className="h-9" onClick={downloadCsv}>
                  <FileDown className="mr-1 h-4 w-4" />
                  CSV
                </Button>
                <Button type="button" className="h-9" onClick={() => { setPrinting(true); track('calc_run', '/board/export/pdf') }}>
                  <Printer className="mr-1 h-4 w-4" />
                  Печать / PDF
                </Button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-muted/30 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Наименование</th>
                    <th className="px-3 py-2 font-medium">Кол-во</th>
                    <th className="px-3 py-2 font-medium">Ед.</th>
                    <th className="px-3 py-2 font-medium">Цена за ед.</th>
                    <th className="px-3 py-2 font-medium">Сумма</th>
                  </tr>
                </thead>
                <tbody>
                  {res.bom.map((r) => {
                    const t = bomRowTotal(r)
                    return (
                      <tr key={r.key} className="border-t">
                        <td className="px-3 py-1.5">{r.name}</td>
                        <td className="px-3 py-1.5 font-mono">{r.qty}</td>
                        <td className="px-3 py-1.5 font-mono text-muted-foreground">{r.unit}</td>
                        <td className="px-3 py-1.5 font-mono text-muted-foreground">{rangeStr(r.unitRange)}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold">{rangeStr(t)}</td>
                      </tr>
                    )
                  })}
                  <tr className="border-t-2">
                    <td className="px-3 py-2 font-bold" colSpan={4}>ИТОГО</td>
                    <td className="px-3 py-2 font-mono font-bold text-brand">{rangeStr([res.priceMin, res.priceMax])}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="px-4 py-3 text-[11.5px] leading-snug text-muted-foreground">
              Цены — ориентировочные диапазоны рынка РФ (аппараты: эконом — IEK/EKF/Chint/ТДМ, премиум — ABB/Legrand/Schneider Electric),
              без доставки и скидок. Кабель посчитан с запасом 15 % на разделку. Перед закупкой сверьте с прайсом поставщика.
            </p>
          </div>
        </>
      ) : (
        <Warnings items={['Не удалось собрать щит — проверьте значения групп.']} />
      )}
      <p className="text-[11px] leading-snug text-muted-foreground">
        Конструктор даёт типовое решение для щита бригады/квартиры: кабель ВВГнг(А)-LS в гофре/штробе,
        табл. 1.3.6 «в воздухе», среда +25 °C, минимальные сечения по СП 256 п. 12.3. Точные условия
        прокладки, селективность и петля фаза-нуль — в профильных калькуляторах; итоговый щит
        сверяется с проектом. Проект щита сохраняется в телефоне и доступен офлайн.
      </p>
    </div>
  )
}
