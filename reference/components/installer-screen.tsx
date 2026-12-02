'use client'

// Экран монтажника (installer по спеке): «Мои задачи на сегодня».
// Принципы спеки: кнопки ≥60px, контраст для солнца, минимум текста,
// голосовой ввод, фотофиксация с GPS, работа офлайн (очередь команд).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  Play, CheckCircle2, Lock, Mic, MicOff, Camera, MapPin, Banknote,
  PackagePlus, RefreshCw, Loader2, Ruler, WifiOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { AppHeader } from '@/components/app/app-header'
import { OfflineBanner } from '@/components/app/sync-indicator'
import { useAppStore } from '@/stores/session'
import { useOfflineStore } from '@/stores/offline'
import { cacheGet, cacheSet } from '@/lib/offline/idb'
import { submitOfflineAware } from '@/lib/offline/commands'
import { useSpeechRecognition, parseVoiceMeasurement } from '@/hooks/use-speech'
import { cn } from '@/lib/utils'

const UNITS = ['м', 'м²', 'шт', 'кг', 'компл', 'точка', 'л']

interface InstallerTask {
  id: string
  title: string
  status: string
  pieceRate: number | null
  object: { id: string; name: string; address: string; status: string }
  estimateItem: { id: string; name: string; unit: string; quantityPlanned: number; status: string } | null
  stageLocked: boolean
  stageName: string | null
  stageStatus: string | null
}

interface InstallerData {
  tasks: InstallerTask[]
  summary: { earningsMonth: number; earningsTotal: number; isManagerView: boolean }
}

const TASK_STATUS_LABELS: Record<string, string> = {
  pending: 'К выполнению',
  in_progress: 'В работе',
  done: 'Готово',
  blocked: 'Блокирована',
}

/** Сжатие фото с камеры до data URL ≤ ~700KB (в проде — MinIO) */
async function fileToCompressedDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas недоступен')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.68)
}

export function InstallerScreen() {
  const user = useAppStore((s) => s.user)
  const openObject = useAppStore((s) => s.openObject)
  const { online, sync, syncing, pending } = useOfflineStore()

  const [data, setData] = useState<InstallerData | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null)

  // Диалоги
  const [measureOpen, setMeasureOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [activeObject, setActiveObject] = useState<{ id: string; name: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/tasks')
      if (res.status === 401) {
        useAppStore.getState().logout()
        return
      }
      if (!res.ok) throw new Error()
      const d = (await res.json()) as InstallerData
      setData(d)
      setFromCache(false)
      await cacheSet('installer_tasks', d)
    } catch {
      const cached = await cacheGet<InstallerData>('installer_tasks')
      if (cached) {
        setData(cached)
        setFromCache(true)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const objects = useMemo(() => {
    if (!data) return []
    const map = new Map<string, { id: string; name: string }>()
    for (const t of data.tasks) map.set(t.object.id, { id: t.object.id, name: t.object.name })
    return [...map.values()]
  }, [data])

  // ---------- Смена статуса задачи (офлайн-устойчивая) ----------
  async function setTaskStatus(task: InstallerTask, status: 'in_progress' | 'done') {
    setBusyTaskId(task.id)
    try {
      const result = await submitOfflineAware(
        'UPDATE_TASK_STATUS',
        { taskId: task.id, status },
        `/api/tasks/${task.id}`,
        'PATCH'
      )
      if (result.queued) {
        toast.success('Сохранено на устройстве — уйдёт при появлении сети', { icon: <WifiOff className="w-4 h-4" /> })
        // Оптимистично обновляем локально
        setData((d) => d ? { ...d, tasks: d.tasks.map((t) => t.id === task.id ? { ...t, status } : t) } : d)
      } else if (result.ok) {
        toast.success(status === 'in_progress' ? 'Работа начата' : 'Задача выполнена')
        void load()
      } else {
        const d = result.data as { conflict?: boolean; stage?: { name: string } } | undefined
        if (result.status === 409 && d?.conflict && d.stage) {
          toast.error(`Этап «${d.stage.name}» не оплачен. Начало работ заблокировано.`, { duration: 6000 })
        } else {
          toast.error(result.error)
        }
      }
    } finally {
      setBusyTaskId(null)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader />
        <div className="flex items-center justify-center py-24 text-muted-foreground">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Загрузка задач…
        </div>
      </div>
    )
  }

  const tasks = data?.tasks ?? []
  const activeTasks = tasks.filter((t) => t.status !== 'done')
  const doneTasks = tasks.filter((t) => t.status === 'done')

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <OfflineBanner />

      <main className="max-w-3xl mx-auto px-4 py-5 pb-24">
        {/* Счётчик сдельной зарплаты (спека: личный счётчик) */}
        <Card className="bg-primary text-primary-foreground border-0 mb-5">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wide text-primary-foreground/70">Сдельная зарплата, месяц</p>
              <p className="text-3xl font-bold mt-1">
                {(data?.summary.earningsMonth ?? 0).toLocaleString('ru-RU')} ₽
              </p>
              <p className="text-xs text-primary-foreground/60 mt-1">
                Всего: {(data?.summary.earningsTotal ?? 0).toLocaleString('ru-RU')} ₽
              </p>
            </div>
            <Banknote className="w-10 h-10 text-brand" />
          </CardContent>
        </Card>

        {fromCache && (
          <div className="mb-4 flex items-center gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <WifiOff className="w-4 h-4" /> Данные из офлайн-кэша. {pending > 0 && `В очереди: ${pending}.`}
            {online && (
              <button className="underline font-medium" onClick={() => void sync()} type="button">
                Синхронизировать
              </button>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Задачи на сегодня</h2>
          <Button variant="ghost" size="sm" className="h-9" onClick={() => void load()}>
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </Button>
        </div>

        {/* Крупные карточки задач (tap-target ≥60px) */}
        <div className="space-y-3">
          {activeTasks.length === 0 && doneTasks.length === 0 && (
            <Card><CardContent className="p-8 text-center text-muted-foreground">
              Задач пока нет. Прораб назначит их из карточки объекта.
            </CardContent></Card>
          )}
          {activeTasks.map((t) => (
            <Card key={t.id} className={cn('overflow-hidden', t.stageLocked && 'border-amber-300')}>
              <CardContent className="p-0">
                <button
                  type="button"
                  onClick={() => openObject(t.object.id)}
                  className="w-full text-left px-4 pt-3.5 pb-2 flex items-start justify-between gap-3 hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground truncate">{t.object.name}</p>
                    <p className="font-semibold text-[17px] leading-snug">{t.title}</p>
                    {t.estimateItem && (
                      <p className="text-sm text-muted-foreground mt-0.5">
                        Объём: {t.estimateItem.quantityPlanned.toLocaleString('ru-RU')} {t.estimateItem.unit}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    {t.pieceRate !== null && (
                      <Badge variant="outline" className="mb-1">сдельно</Badge>
                    )}
                    <p className={cn('text-xs font-medium', t.stageLocked ? 'text-amber-600' : 'text-emerald-600')}>
                      {t.stageStatus === 'awaiting_payment' ? 'Этап: ждём оплату'
                        : t.stageStatus === 'paid' ? 'Этап: оплачен'
                        : t.stageStatus === 'in_progress' ? 'Этап: идут работы'
                        : t.stageStatus === 'completed' ? 'Этап: выполнен'
                        : t.stageStatus === 'closed' ? 'Этап: закрыт' : ''}
                    </p>
                  </div>
                </button>

                <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-2">
                  {t.status === 'pending' && (
                    <Button
                      size="lg"
                      className="h-[60px] text-base font-bold"
                      disabled={t.stageLocked || busyTaskId === t.id}
                      onClick={() => void setTaskStatus(t, 'in_progress')}
                    >
                      {busyTaskId === t.id ? <Loader2 className="w-5 h-5 animate-spin" /> : t.stageLocked
                        ? <><Lock className="w-5 h-5 mr-2" /> Ждём оплату</>
                        : <><Play className="w-5 h-5 mr-2" /> Начать работу</>}
                    </Button>
                  )}
                  {t.status === 'pending' && (
                    <Button
                      size="lg"
                      variant="outline"
                      className="h-[60px] text-base"
                      onClick={() => { setActiveObject({ id: t.object.id, name: t.object.name }); setMeasureOpen(true) }}
                    >
                      <Ruler className="w-5 h-5 mr-2" /> Замер
                    </Button>
                  )}
                  {t.status === 'in_progress' && (
                    <Button
                      size="lg"
                      className="h-[60px] text-base font-bold bg-emerald-600 hover:bg-emerald-700"
                      disabled={busyTaskId === t.id}
                      onClick={() => void setTaskStatus(t, 'done')}
                    >
                      {busyTaskId === t.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <><CheckCircle2 className="w-5 h-5 mr-2" /> Готово</>}
                    </Button>
                  )}
                  {t.status === 'in_progress' && (
                    <Button
                      size="lg"
                      variant="outline"
                      className="h-[60px] text-base"
                      onClick={() => { setActiveObject({ id: t.object.id, name: t.object.name }); setRequestOpen(true) }}
                    >
                      <PackagePlus className="w-5 h-5 mr-2" /> Материалы
                    </Button>
                  )}
                  {t.status === 'blocked' && (
                    <div className="col-span-2 h-[60px] rounded-lg bg-muted flex items-center justify-center text-muted-foreground font-medium">
                      <Lock className="w-5 h-5 mr-2" /> Задача блокирована
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}

          {doneTasks.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-muted-foreground mt-6">Выполнено сегодня</h3>
              {doneTasks.map((t) => (
                <Card key={t.id} className="opacity-70">
                  <CardContent className="p-3.5 flex items-center gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{t.title}</p>
                      <p className="text-xs text-muted-foreground">{t.object.name}</p>
                    </div>
                    {t.pieceRate !== null && <Badge variant="outline">сдельно</Badge>}
                  </CardContent>
                </Card>
              ))}
            </>
          )}
        </div>

        {/* Быстрые действия: замер и заявка для активного объекта */}
        {objects.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button
              size="lg"
              variant="outline"
              className="h-[60px] text-base"
              onClick={() => { setActiveObject(objects[0]); setMeasureOpen(true) }}
            >
              <Ruler className="w-5 h-5 mr-2" /> Новый замер
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-[60px] text-base"
              onClick={() => { setActiveObject(objects[0]); setRequestOpen(true) }}
            >
              <PackagePlus className="w-5 h-5 mr-2" /> Заявка на материал
            </Button>
          </div>
        )}
      </main>

      <MeasurementDialog
        open={measureOpen}
        onOpenChange={setMeasureOpen}
        object={activeObject}
        onSaved={() => void load()}
      />
      <MaterialRequestDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        object={activeObject}
      />
    </div>
  )
}

// ============================================================
//  Диалог замера: камера + GPS + голосовой ввод
// ============================================================

function MeasurementDialog({
  open, onOpenChange, object, onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  object: { id: string; name: string } | null
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('м')
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const speech = useSpeechRecognition()

  useEffect(() => {
    if (!open) return
    setGps(null)
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setGps({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) }),
        () => undefined,
        { timeout: 8000 }
      )
    }
  }, [open])

  function applyVoice() {
    speech.start((text) => {
      const parsed = parseVoiceMeasurement(text)
      if (parsed.quantity !== null) setQuantity(String(parsed.quantity))
      if (parsed.unit) setUnit(parsed.unit)
      if (parsed.name.length >= 2) setName(parsed.name)
      toast.info(`Распознано: «${text}»`, { duration: 4000 })
    })
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await fileToCompressedDataUrl(file)
      setPhoto(dataUrl)
    } catch {
      toast.error('Не удалось обработать фото')
    }
  }

  async function save() {
    if (!object) return
    if (name.trim().length < 2 || !quantity) {
      toast.error('Укажите наименование и количество')
      return
    }
    setSaving(true)
    try {
      const result = await submitOfflineAware(
        'ADD_MEASUREMENT',
        {
          objectId: object.id,
          name: name.trim(),
          quantity: parseFloat(quantity.replace(',', '.')),
          unit,
          notes: notes.trim() || null,
          gpsLat: gps?.lat ?? null,
          gpsLng: gps?.lng ?? null,
          photoDataUrls: photo ? [photo] : [],
          voiceNoteText: speech.transcript || null,
        },
        `/api/objects/${object.id}/measurements`
      )
      if (result.queued) {
        toast.success('Замер сохранён на устройстве — уйдёт при появлении сети')
      } else if (result.ok) {
        toast.success('Замер добавлен')
        onSaved()
      } else {
        toast.error(result.error)
        return
      }
      setName(''); setQuantity(''); setNotes(''); setPhoto(null)
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Новый замер</DialogTitle>
          <DialogDescription>{object?.name ?? 'Выберите объект задачей выше'}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5">
          <div className="flex gap-2">
            <Input
              placeholder="Что замерили: кабель, трасса…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 text-base"
            />
            {speech.supported && (
              <Button
                type="button"
                variant={speech.listening ? 'destructive' : 'outline'}
                className="h-12 w-12 shrink-0"
                onClick={() => (speech.listening ? speech.stop() : applyVoice())}
                aria-label="Голосовой ввод"
              >
                {speech.listening ? <MicOff className="w-5 h-5 animate-pulse" /> : <Mic className="w-5 h-5" />}
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Количество</Label>
              <Input
                type="number" inputMode="decimal" min="0" step="0.1"
                value={quantity} onChange={(e) => setQuantity(e.target.value)}
                className="h-12 text-base"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Единица</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger className="h-12 text-base"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Input
            placeholder="Заметка голосом или текстом"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-12 text-base"
          />

          <div className="flex items-center gap-2">
            <input
              ref={photoInputRef} type="file" accept="image/*" capture="environment"
              className="hidden" onChange={(e) => void onPhoto(e)}
            />
            <Button type="button" variant="outline" className="h-[52px] flex-1" onClick={() => photoInputRef.current?.click()}>
              <Camera className="w-5 h-5 mr-2" /> {photo ? 'Фото добавлено' : 'Фотофиксация'}
            </Button>
            <div className="h-[52px] px-3 rounded-lg border flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className={cn('w-4 h-4', gps ? 'text-emerald-600' : 'text-muted-foreground/50')} />
              {gps ? `${gps.lat}, ${gps.lng}` : 'GPS…'}
            </div>
          </div>

          {photo && (
            <div className="flex items-center gap-3">
              <img src={photo} alt="Фото замера" className="w-16 h-16 rounded-lg object-cover border" />
              <Button variant="ghost" size="sm" onClick={() => setPhoto(null)}>Убрать фото</Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button className="h-[60px] text-base font-bold w-full" disabled={saving || !object} onClick={() => void save()}>
            {saving ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
            Сохранить замер
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
//  Диалог заявки на материалы (голосом или списком)
// ============================================================

function MaterialRequestDialog({
  open, onOpenChange, object,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  object: { id: string; name: string } | null
}) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('шт')
  const [urgency, setUrgency] = useState<'low' | 'normal' | 'high'>('normal')
  const [saving, setSaving] = useState(false)
  const speech = useSpeechRecognition()

  function applyVoice() {
    speech.start((text) => {
      const parsed = parseVoiceMeasurement(text)
      if (parsed.quantity !== null) setQuantity(String(parsed.quantity))
      if (parsed.unit) setUnit(parsed.unit)
      if (parsed.name.length >= 2) setName(parsed.name)
      toast.info(`Распознано: «${text}»`, { duration: 4000 })
    })
  }

  async function save() {
    if (!object) return
    if (name.trim().length < 2 || !quantity) {
      toast.error('Укажите материал и количество')
      return
    }
    setSaving(true)
    try {
      const result = await submitOfflineAware(
        'ADD_MATERIAL_REQUEST',
        {
          objectId: object.id,
          name: name.trim(),
          quantity: parseFloat(quantity.replace(',', '.')),
          unit,
          urgency,
        },
        `/api/objects/${object.id}/material-requests`
      )
      if (result.queued) {
        toast.success('Заявка сохранена на устройстве — уйдёт при появлении сети')
      } else if (result.ok) {
        toast.success('Заявка отправлена снабженцу')
      } else {
        toast.error(result.error)
        return
      }
      setName(''); setQuantity(''); setUrgency('normal')
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Заявка на материалы</DialogTitle>
          <DialogDescription>{object?.name ?? ''}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5">
          <div className="flex gap-2">
            <Input
              placeholder="Материал: кабель ВВГнг 3х2,5…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 text-base"
            />
            {speech.supported && (
              <Button
                type="button"
                variant={speech.listening ? 'destructive' : 'outline'}
                className="h-12 w-12 shrink-0"
                onClick={() => (speech.listening ? speech.stop() : applyVoice())}
                aria-label="Голосовой ввод"
              >
                {speech.listening ? <MicOff className="w-5 h-5 animate-pulse" /> : <Mic className="w-5 h-5" />}
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Количество</Label>
              <Input
                type="number" inputMode="decimal" min="0" step="0.1"
                value={quantity} onChange={(e) => setQuantity(e.target.value)}
                className="h-12 text-base"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Единица</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger className="h-12 text-base"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Срочность</Label>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['low', 'Низкая'], ['normal', 'Обычная'], ['high', 'Срочно'],
              ] as const).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setUrgency(v)}
                  className={cn(
                    'h-[52px] rounded-lg border text-base font-medium transition-colors',
                    urgency === v
                      ? v === 'high' ? 'bg-red-600 text-white border-red-600' : 'bg-primary text-white border-primary'
                      : 'bg-background hover:bg-muted'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button className="h-[60px] text-base font-bold w-full" disabled={saving || !object} onClick={() => void save()}>
            {saving ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
            Отправить снабженцу
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
