
// ============================================================
//  UI-кит калькуляторов МОНТАЖ (единый стиль приложения).
//  Расчётные ядра — портированы из СП52 (Kimi), чистые TS-функции
//  в src/lib/calc/*: результат + пошаговое решение + ссылка на норму.
// ============================================================

import type { ReactNode } from 'react'
import { Check, AlertTriangle, XCircle, ChevronDown, Sigma } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { EngineStatus, EngineStep } from '@montazh/calc-core/common'
import type { NormCard } from '@montazh/norms-data/handbook'

/* ---------- Поля ввода ---------- */

export function CalcField({ label, hint, children, className }: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="block text-xs font-medium text-muted-foreground">
        {label}
        {hint ? <span className="ml-1 text-[11px] opacity-70">· {hint}</span> : null}
      </label>
      {children}
    </div>
  )
}

/** Сегментный переключатель (1 ф / 3 ф, медь/алюминий и т.п.) */
export function SegGroup<T extends string>({ options, value, onChange, className }: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div className={cn('grid gap-1 rounded-lg border bg-muted/40 p-1', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }} role="group">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-10 rounded-md px-2 text-sm transition-colors',
            value === o.value
              ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Числовое поле с моноширинным вводом */
export function NumInput({ value, onChange, min, max, step, placeholder, unit, className }: {
  value: string
  onChange: (v: string) => void
  min?: number
  max?: number
  step?: number
  placeholder?: string
  unit?: string
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="h-12 w-full rounded-md border bg-background px-3 pr-12 font-mono text-[15px] outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary/30"
        value={value}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {unit ? <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span> : null}
    </div>
  )
}

export function SelectInput({ value, onChange, options, className }: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      <select
        className="h-12 w-full appearance-none rounded-md border bg-background px-3 pr-9 text-[15px] outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary/30"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  )
}

/* ---------- Результат ---------- */

export function ResultPanel({ status, verdict, rows, norm, actions }: {
  status: EngineStatus
  verdict: string
  rows: { label: string; value: string; danger?: boolean }[]
  norm?: ReactNode
  actions?: ReactNode
}) {
  const meta = status === 'ok'
    ? { icon: Check, ring: 'border-emerald-500/40 bg-emerald-500/5', text: 'text-emerald-600 dark:text-emerald-400', label: 'Норма выполняется', strip: 'bg-emerald-500' }
    : status === 'warning'
      ? { icon: AlertTriangle, ring: 'border-amber-500/40 bg-amber-500/5', text: 'text-amber-600 dark:text-amber-400', label: 'Предупреждение', strip: 'bg-amber-500' }
      : { icon: XCircle, ring: 'border-red-500/40 bg-red-500/5', text: 'text-red-600 dark:text-red-400', label: 'Норма не выполняется', strip: 'bg-red-500' }
  const Icon = meta.icon
  return (
    <div className={cn('relative overflow-hidden rounded-lg border p-4 pl-5', meta.ring)}>
      <span className={cn('absolute inset-y-0 left-0 w-1', meta.strip)} aria-hidden />
      <div className={cn('mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide', meta.text)}>
        <Icon className="h-4 w-4" />
        {meta.label}
      </div>
      <p className="text-lg font-bold leading-tight">{verdict}</p>
      {rows.length > 0 && (
        <dl className="mt-3 space-y-1.5">
          {rows.map((r) => (
            <div key={r.label} className="flex items-baseline justify-between gap-3 border-b border-dashed border-border/70 pb-1.5 last:border-0 last:pb-0">
              <dt className="text-sm text-muted-foreground">{r.label}</dt>
              <dd className={cn('font-mono text-sm font-semibold', r.danger ? meta.text : 'text-foreground')}>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {norm ? <div className="mt-3 flex flex-wrap items-center gap-1.5">{norm}</div> : null}
      {actions ? <div className="mt-3">{actions}</div> : null}
    </div>
  )
}

/** Чип-ссылка на пункт нормы — открывает справочник с якорем */
export function NormChip({ label, anchor, onOpen }: {
  label: string
  anchor: string
  onOpen?: (anchor: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen?.(anchor)}
      className="inline-flex h-7 items-center gap-1.5 rounded-full border bg-muted/50 px-2.5 font-mono text-[11.5px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
      title="Открыть пункт в справочнике норм"
    >
      <span className="font-sans text-[13px] font-bold text-brand" aria-hidden>§</span>
      {label}
    </button>
  )
}

/* ---------- Пошаговое решение ---------- */

export function SolutionSteps({ steps }: { steps: EngineStep[] }) {
  if (!steps?.length) return null
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center gap-2 border-b px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Sigma className="h-3.5 w-3.5" />
        Пошаговое решение
      </div>
      <ol className="divide-y">
        {steps.map((s, i) => (
          <li key={i} className="px-4 py-3">
            <p className="text-sm font-semibold">{i + 1}. {s.title}</p>
            {s.formula ? <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">{s.formula}</p> : null}
            {s.substitution ? <p className="mt-0.5 break-words font-mono text-[12.5px] text-foreground/90">{s.substitution}</p> : null}
          </li>
        ))}
      </ol>
    </div>
  )
}

export function WarningList({ items }: { items: string[] }) {
  if (!items?.length) return null
  return (
    <ul className="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-700 dark:text-amber-400">
      {items.map((w, i) => (
        <li key={i} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{w}</li>
      ))}
    </ul>
  )
}

export function Disclaimer({ text }: { text?: string }) {
  return (
    <p className="rounded-lg bg-muted/50 px-3 py-2 text-[11.5px] leading-snug text-muted-foreground">
      {text ?? 'Расчёт предварительный, для типовых условий. Монтаж выполняет квалифицированный специалист; итоговые решения — по проекту и местным условиям.'}
    </p>
  )
}

/* ---------- Карточка результата калькулятора (для витрины шаблонов) ---------- */

export function NormCardTable({ card }: { card: NormCard }) {
  if (!card.tables?.length) return null
  return (
    <div className="space-y-3">
      {card.tables.map((t, ti) => (
        <div key={ti} className="overflow-x-auto rounded-lg border">
          {t.title ? <p className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">{t.title}</p> : null}
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-muted/30 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-medium">{t.firstColumn}</th>
                {t.columns.map((c, ci) => <th key={ci} className="px-3 py-2 font-medium">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((row, ri) => (
                <tr key={ri} className="border-t">
                  {row.map((cell, ci) => (
                    <td key={ci} className={cn('px-3 py-1.5', ci === 0 ? 'font-medium' : 'font-mono text-foreground/90')}>
                      {cell ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}
