'use client'

// ============================================================
//  Онбординг v2 — воронка Табунова: сначала выбор ЗАДАЧИ клиента
//  («вам нужно то или то»), потом живая ценность, пейволл в конце.
//
//  Что упрощено против v1 (5 экранов → 3 + пейволл):
//  • Убран вопрос «Кто вы?» (5 ролей) — гость пришёл решить задачу,
//    а не классифицировать себя по оргструктуре.
//  • Убран экран болей (15 вариантов «цены вопроса») — маркетинг
//    вместо функции; ценность показываем делом, не словами.
//  • Один экран — одно действие, прогресс «шаг N из 3».
//  • Ветки «калькуляторы» и «нормы» ведут в РЕАЛЬНЫЕ инструменты
//    сразу, без регистрации — ценность до пейволла.
//
//  Маршруты: щит → сборка → результат → пейволл «сохранить»;
//  объекты → пейволл с превью ценности; инструменты → сразу в дело.
//  Тема — фирменный «тёмный асфальт + янтарный» лендинга v8 (скоуп
//  .onb в landing.css перекрашивает семантические токены): воронка
//  должна выглядеть непрерывной от лендинга до пейволла.
// ============================================================

import { useMemo, useState } from 'react'
import {
  Cable, CircuitBoard, Droplets, Fan, Flame, Lightbulb, Plug, ScrollText,
  WashingMachine, Building2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppStore } from '@/stores/session'
import { cn } from '@/lib/utils'
import { planBoard, type BoardGroupInput } from '@/lib/calc/board'
import { BOARD_GROUP_PRESETS } from '@/data/norms/board'
import { toast } from 'sonner'

/** 12345 → «12 345 ₽» (как в смете) */
const rub = (v: number): string => new Intl.NumberFormat('ru-RU').format(Math.round(v)) + ' ₽'

type Icon = React.ComponentType<{ className?: string; strokeWidth?: number }>

/* ---------- Шаг 1: задачи клиента (выбор проблемы, не роли) ---------- */

type TaskId = 'board' | 'cable' | 'norms' | 'objects'

interface Task {
  id: TaskId
  icon: Icon
  title: string
  /** Одна строка: что получит, а не кто он такой */
  sub: string
}

const TASKS: Task[] = [
  {
    id: 'board',
    icon: CircuitBoard,
    title: 'Собрать щит и смету закупки',
    sub: 'Тапните группы — кабель, автоматы, УЗО и закупка в рублях посчитаются сами',
  },
  {
    id: 'cable',
    icon: Cable,
    title: 'Посчитать кабель и автомат',
    sub: 'Мощность или ток → сечение по ПУЭ, автомат и УЗО в цвет',
  },
  {
    id: 'norms',
    icon: ScrollText,
    title: 'Проверить нормы ПУЭ и ГОСТ',
    sub: '25 карточек-таблиц с поиском по пункту — офлайн',
  },
  {
    id: 'objects',
    icon: Building2,
    title: 'Вести объекты: замеры, материалы, деньги',
    sub: 'Замер с фото и GPS, ведомость, заявки и оплаты — собираются сами',
  },
]

/* ---------- Шаг 2: чипы типовых групп (мини-конструктор щита) ---------- */

const CHIP_PRESETS = [
  { id: 'light', icon: Lightbulb },
  { id: 'sockets', icon: Plug },
  { id: 'hob', icon: Flame },
  { id: 'water-heater', icon: Droplets },
  { id: 'aircon', icon: Fan },
  { id: 'washing', icon: WashingMachine },
] as const

function presetOf(id: string) {
  return BOARD_GROUP_PRESETS.find((p) => p.id === id) ?? BOARD_GROUP_PRESETS[0]
}

let uid = 0
function miniGroup(presetId: string): BoardGroupInput {
  const p = presetOf(presetId)
  uid += 1
  return {
    id: `onb${uid}-${Date.now()}`,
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

/** Итог мини-щита (чистая функция входа) */
function buildBoard(presetIds: string[]) {
  return planBoard({
    groups: presetIds.map(miniGroup),
    inputPhases: 1,
    supplyKw: null,
    fireRcd: true,
    priceTier: 'budget',
  })
}

/* ---------- Персист выбора между визитами ---------- */

const LS_KEY = 'mpwa_onboarding_v2'

function loadSavedTask(): TaskId | null {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as { task?: TaskId }
    return p.task ?? null
  } catch {
    return null
  }
}

function saveTask(task: TaskId | null) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ task }))
  } catch { /* приватный режим — просто не запоминаем */ }
}

/** Стабильный отпечаток устройства для антиабьюза бесплатного периода */
function getDeviceId(): string {
  try {
    let id = localStorage.getItem('mpwa_device_id')
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem('mpwa_device_id', id)
    }
    document.cookie = `mpwa_device_id=${id}; path=/; max-age=31536000; samesite=lax`
    return id
  } catch {
    return ''
  }
}

/* ---------- UI-примитивы ---------- */

/** Тонкий прогресс-бар + «шаг N из 3» */
function Progress({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-300"
          style={{ width: `${(step / total) * 100}%` }}
        />
      </div>
      <span className="shrink-0 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        шаг {step} из {total}
      </span>
    </div>
  )
}

/** Большая карточка-выбор: один тап, выбор — фирменным янтарным */
function ChoiceCard({
  onClick, icon: Icon, title, sub,
}: {
  onClick: () => void
  icon: Icon
  title: string
  sub?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full items-start gap-3 rounded-xl border-2 border-border bg-card p-4 text-left transition-colors min-h-[72px] hover:border-brand/50 hover:bg-accent/30"
    >
      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand transition-colors group-hover:bg-brand group-hover:text-brand-foreground">
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold leading-tight">{title}</span>
        {sub ? <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">{sub}</span> : null}
      </span>
    </button>
  )
}

/* ==================== Экран ==================== */

type Step = 1 | 2 | 3 | 4 // 4 = пейволл (после ценности, вне прогресса)

export function OnboardingScreen() {
  const setView = useAppStore((s) => s.setView)
  const setUser = useAppStore((s) => s.setUser)

  const [step, setStep] = useState<Step>(1)
  /** Выбранная задача шага 1 (persist между визитами) */
  const [taskId, setTaskId] = useState<TaskId | null>(() => loadSavedTask())
  /** Вариант пейволла: board = после результата, objects = ценность-превью */
  const [paywallFor, setPaywallFor] = useState<'board' | 'objects'>('board')
  /** Выбранные группы мини-щита (шаг 2) */
  const [picks, setPicks] = useState<string[]>(['sockets', 'light'])
  /** Пейволл */
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pickTask = (id: TaskId) => {
    saveTask(id)
    setTaskId(id)
    if (id === 'board') setStep(2)          // воронка: сборка → результат → пейволл
    else if (id === 'objects') { setPaywallFor('objects'); setStep(4) } // ценность-превью → пейволл
    else if (id === 'cable') setView('calc')   // реальный инструмент — сразу
    else setView('norms')                      // реальный справочник — сразу
  }

  const togglePick = (id: string) =>
    setPicks((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  // Живой расчёт мини-щита — пересчитывается на каждом тапе (шаги 2–3)
  const board = useMemo(() => (picks.length ? buildBoard(picks) : null), [picks])

  const back = () => {
    if (step === 1) setView('landing')
    else if (step === 4) setStep(paywallFor === 'board' ? 3 : 1)
    else setStep((step - 1) as Step)
  }

  /** Пейволл: регистрация с двумя полями — остальное подставит сервер */
  async function register() {
    if (pending) return
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Введите e-mail'); return }
    if (password.length < 8) { setError('Пароль — не короче 8 символов'); return }
    setPending(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, deviceId: getDeviceId() }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Не удалось создать аккаунт')
        return
      }
      if (data.trialBlocked) {
        toast.warning('Бесплатные сутки уже были использованы на этом устройстве. Аккаунт создан на тарифе «Старт».', { duration: 9000 })
      } else {
        toast.success('Готово! Сутки всего тарифа бесплатно — организация создана автоматически.', { duration: 8000 })
      }
      const user = {
        ...data.user,
        company: {
          subscriptionPlan: data.subscription?.plan,
          subscriptionUntil: data.subscription?.until ?? null,
          subscriptionActive: Boolean(data.subscription?.active),
        },
      }
      setUser(user)
      // Ценность свежа: после расчёта щита — сразу в инструменты;
      // ветка «объекты» ведёт на главный экран роли (дашборд/объекты)
      if (paywallFor !== 'objects') setView('calc')
    } catch {
      setError('Сервер недоступен. Проверьте соединение.')
    } finally {
      setPending(false)
    }
  }

  const canNext = (step === 2 && picks.length > 0) || step === 3

  const nextLabel = step === 2 ? 'Показать результат' : 'Сохранить результат'

  return (
    <main className="onb flex min-h-screen flex-col tech-grid">
      {/* ===== Шапка: назад + прогресс (или «пропустить» на пейволле) ===== */}
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={back}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
            {step === 1 ? 'На главную' : 'Назад'}
          </button>
          <div className="mx-1 flex-1">
            {step <= 3 ? <Progress step={step} total={3} /> : null}
          </div>
          {step < 4 ? (
            <button
              type="button"
              onClick={() => setView('calc')}
              className="inline-flex min-h-[40px] items-center rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Пропустить
            </button>
          ) : null}
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl flex-1 px-4 pb-10 pt-6">
        {/* ==================== Шаг 1: что вам нужно ==================== */}
        {step === 1 && (
          <section>
            <h1 className="text-3xl font-bold tracking-tight">Что вам нужно?</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">
              Один тап — откроем то, что решает вашу задачу. Без регистрации.
            </p>
            <div className="mt-6 grid gap-3" role="group" aria-label="Ваша задача">
              {TASKS.map((t) => (
                <ChoiceCard
                  key={t.id}
                  onClick={() => pickTask(t.id)}
                  icon={t.icon}
                  title={t.title}
                  sub={t.sub}
                />
              ))}
            </div>
          </section>
        )}

        {/* ==================== Шаг 2: ПОЛЬЗУЕМСЯ — мини-щит ==================== */}
        {step === 2 && (
          <section>
            <h1 className="text-3xl font-bold tracking-tight">Соберите щит за минуту</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">
              Тапните нужные группы — кабель, автоматы и УЗО подберёт АВТОРЕЖИМ. Без регистрации.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2" role="group" aria-label="Группы щита">
              {CHIP_PRESETS.map(({ id, icon: Icon }) => {
                const p = presetOf(id)
                const on = picks.includes(id)
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => togglePick(id)}
                    aria-pressed={on}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border-2 bg-card p-4 text-left transition-colors',
                      on ? 'border-brand bg-brand/10' : 'border-border hover:border-brand/50 hover:bg-accent/30',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors',
                        on ? 'bg-brand text-brand-foreground' : 'bg-brand/10 text-brand',
                      )}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold leading-tight">{p.title}</span>
                      <span className="mt-0.5 block font-mono text-[11.5px] text-muted-foreground">
                        {String(p.powerKw).replace('.', ',')} кВт
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-4 rounded-lg bg-muted/60 px-4 py-3 text-[13px] text-muted-foreground">
              {picks.length === 0
                ? 'Выберите хотя бы одну группу.'
                : `Групп выбрано: ${picks.length}. Дальше — кабель, автоматы, УЗО и смета закупки посчитаются сами.`}
            </p>
          </section>
        )}

        {/* ==================== Шаг 3: РЕЗУЛЬТАТ (вау) ==================== */}
        {step === 3 && board && (
          <section>
            <div className="inline-flex items-center gap-2 rounded-full bg-brand/15 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">
              готово — за 1 минуту
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">Ваш щит собран</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">
              Каждая линия — кабель, автомат и УЗО по нормам, со ссылками на пункты.
            </p>

            {/* Линии щита */}
            <div className="mt-5 overflow-hidden rounded-xl border bg-card">
              {board.lines.map((l, i) => (
                <div
                  key={l.groupId}
                  className={cn('flex items-start gap-3 px-4 py-3', i > 0 && 'border-t')}
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[12px] font-bold text-brand">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold leading-tight">{l.title}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                      {l.cableBrand} · автомат {l.breakerA ?? '—'} А, кривая {l.curve}
                      {l.rcdMa ? ` · ${l.rcbo ? 'АВДТ' : 'УЗО'} ${l.rcdMa} мА` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[12px] text-muted-foreground">
                    {l.cableMeters} м
                  </span>
                </div>
              ))}
              <div className="border-t bg-muted/40 px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13.5px] text-muted-foreground">
                    Вводной автомат {board.recommendedInA ?? '—'} А · бокс на {board.boxModules ?? '—'} модулей
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">закупка</span>
                    <span className="block font-bold text-[15px]">{rub(board.priceMin)} — {rub(board.priceMax)}</span>
                  </span>
                </div>
              </div>
            </div>

            <p className="mt-3 text-center font-mono text-[11px] text-muted-foreground">
              ПУЭ табл. 1.3.6 · ГОСТ Р 50571.4.43 п. 433.1 · ПУЭ 7.1.79 / 7.1.82 / 7.1.83
            </p>

            {/* Что дальше — конкретика вместо маркетинга */}
            <div className="mt-4 rounded-xl border border-brand/40 bg-brand/5 p-4">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-brand">Что дальше</p>
              <p className="mt-1 text-[14.5px] leading-snug">
                Однолинейная схема, PDF для заказчика и спецификация поставщику —
                сохраните расчёт, чтобы не собрать его заново.
              </p>
            </div>
          </section>
        )}

        {/* ==================== Шаг 4: ПЕЙВОЛЛ (после ценности) ==================== */}
        {step === 4 && (
          <section>
            {paywallFor === 'board' ? (
              <>
                <h1 className="text-3xl font-bold tracking-tight">Сохраните, чтобы не потерять</h1>
                <p className="mt-2 text-[15px] text-muted-foreground">
                  Расчёт привязывается к аккаунту. Всего два поля — организация и имя подставятся сами.
                </p>
                {board ? (
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                    <span className="text-[13.5px] text-muted-foreground">
                      Ваш расчёт: {board.lines.length} {board.lines.length === 1 ? 'линия' : board.lines.length < 5 ? 'линии' : 'линий'}
                    </span>
                    <span className="shrink-0 font-mono text-[13px] font-semibold">
                      {rub(board.priceMin)} — {rub(board.priceMax)}
                    </span>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <h1 className="text-3xl font-bold tracking-tight">Объекты и акты — в одном месте</h1>
                <p className="mt-2 text-[15px] text-muted-foreground">
                  Заведите аккаунт и ведите работы от замера до оплаты:
                </p>
                <ul className="mt-4 space-y-2.5">
                  {[
                    'Замер с фото и GPS — минута прямо у объекта',
                    'Ведомость и заявки на материал собираются сами',
                    'Оплаты по этапам: светофор покажет, что принято и оплачено',
                  ].map((s) => (
                    <li key={s} className="flex items-start gap-2.5 text-[14.5px] leading-snug">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <div className="mt-6 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
              <div className="space-y-2">
                <Label htmlFor="onb-email">E-mail</Label>
                <Input
                  id="onb-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@company.ru"
                  className="h-12 text-base"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(null) }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="onb-password">Пароль</Label>
                <Input
                  id="onb-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="не короче 8 символов"
                  className="h-12 text-base"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(null) }}
                />
              </div>
              {error && (
                <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">{error}</p>
              )}
              <Button
                type="button"
                size="lg"
                disabled={pending}
                onClick={register}
                className="h-[56px] w-full text-base font-semibold bg-brand text-brand-foreground hover:bg-brand/90"
              >
                {pending ? 'Создаём…' : 'Создать аккаунт — сутки бесплатно'}
              </Button>
              <p className="text-center text-[12px] leading-snug text-muted-foreground">
                Без карты. Первые сутки — тариф «Расширенный» целиком, дальше — от 790 ₽/мес.
                Название организации и имя можно поменять в настройках.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setView('calc')}
              className="mx-auto mt-4 block text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Не сейчас — просто посмотреть инструменты
            </button>
          </section>
        )}
      </div>

      {/* ===== Нижняя панель: одна главная кнопка на экран ===== */}
      {step >= 2 && step <= 3 && (
        <footer className="sticky bottom-0 border-t bg-background/95 backdrop-blur">
          <div className="mx-auto w-full max-w-2xl px-4 py-3">
            <Button
              type="button"
              size="lg"
              disabled={!canNext}
              onClick={() => {
                if (step === 3) { setPaywallFor('board'); setStep(4); return }
                setStep((step + 1) as Step)
              }}
              className="h-[56px] w-full text-base font-semibold bg-brand text-brand-foreground hover:bg-brand/90"
            >
              {nextLabel}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="ml-1 h-5 w-5" aria-hidden>
                <path d="m9 18 6-6-6-6" />
              </svg>
            </Button>
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="mx-auto mt-2 block text-[13px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Назад к выбору задачи
              </button>
            )}
          </div>
        </footer>
      )}
    </main>
  )
}
