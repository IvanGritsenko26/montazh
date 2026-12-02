'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  Bot, LogOut, RefreshCw, CreditCard, Loader2, Check, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/stores/session'
import { PLANS, planPriceLabel } from '@/lib/plans'
import type { SessionUser } from '@/lib/types'

/**
 * Экран «Подписка истекла»: перекрывает рабочие экраны, когда
 * company.subscriptionActive === false (бесплатный период закончился,
 * «бесплатно второй раз» не выдаётся, оплата не продлена).
 * При входе автоматически пробуем ежемесячное списание по сохранённой
 * карте (если автопродление не отключено — «отписка» здесь же).
 */
export function PaywallScreen() {
  const logout = useAppStore((s) => s.logout)
  const setUser = useAppStore((s) => s.setUser)
  const user = useAppStore((s) => s.user)
  const [checking, setChecking] = useState(false)
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  const company = user?.company
  const autoRenew = company?.autoRenew !== false
  const hasSavedMethod = Boolean(company?.hasSavedMethod)

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/me')
      if (!res.ok) return false
      const data = await res.json()
      setUser(data.user)
      return data.user?.company?.subscriptionActive !== false
    } catch {
      return false
    }
  }, [setUser])

  // Автопродление: пока пользователь не отписался, при входе на истёкшую
  // подписку списываем раз в месяц по сохранённой карте — без его участия
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!hasSavedMethod || !autoRenew) return
      try {
        const res = await fetch('/api/subscription/yookassa/renew', { method: 'POST' })
        const d = await res.json().catch(() => ({}))
        if (cancelled) return
        if (d?.renewed) {
          const ok = await refreshSession()
          if (ok) toast.success('Подписка продлена автоматически — списание по сохранённой карте.')
        } else if (d?.pending) {
          toast.info('Списание по сохранённой карте в обработке — подтвердим автоматически через пару секунд.')
        }
        // skipped (no-method / no-keys / autorenew-off) — молча показываем paywall
      } catch { /* сеть — просто показываем paywall */ }
    })()
    return () => { cancelled = true }
  }, [hasSavedMethod, autoRenew, refreshSession])

  async function recheck() {
    setChecking(true)
    try {
      const ok = await refreshSession()
      if (ok) {
        toast.success('Подписка активна — добро пожаловать обратно!')
        return
      }
      toast.info('Подписка всё ещё неактивна. После оплаты нажмите эту кнопку ещё раз.')
    } catch {
      toast.error('Сервер недоступен. Проверьте соединение.')
    } finally {
      setChecking(false)
    }
  }

  async function toggleAutoRenew() {
    setBusy(true)
    try {
      const res = await fetch('/api/subscription/autorenew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !autoRenew }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(d.error ?? 'Не удалось изменить настройку')
        return
      }
      setUser({ ...user, company: { ...company, autoRenew: d.enabled } } as SessionUser)
      toast.success(
        d.enabled
          ? 'Автопродление включено: раз в месяц списываем стоимость тарифа по сохранённой карте.'
          : 'Автопродление отключено: списаний больше не будет. Оплаченный период работает до конца.',
        { duration: 7000 },
      )
    } catch {
      toast.error('Сервер недоступен')
    } finally {
      setBusy(false)
    }
  }

  async function startPayment() {
    setChecking(true)
    try {
      const res = await fetch('/api/subscription/yookassa/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: 'basic' }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.paymentUrl) {
        window.location.href = data.paymentUrl
        return
      }
      if (res.ok && data?.demo) {
        toast.info('Оплата подключена в тестовом режиме: деньги не списываются. На боевом ключе ЮKassa здесь откроется оплата картой.', { duration: 9000 })
        return
      }
      toast.info('Онлайн-оплата ещё подключается. Напишите нам — активируем тариф вручную.', { duration: 9000 })
    } catch {
      toast.info('Онлайн-оплата ещё подключается. Напишите нам — активируем тариф вручную.', { duration: 9000 })
    } finally {
      setChecking(false)
    }
  }

  async function signOut() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // выход работает и без ответа сервера
    }
    logout()
    router.refresh()
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center tech-grid p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-lg bg-[#0F2B4A] flex items-center justify-center shadow-lg">
            <Bot className="w-9 h-9 text-white" strokeWidth={1.6} />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#0F2B4A]">Подписка истекла</h1>
          <p className="mt-2 text-muted-foreground text-sm text-center">
            Бесплатный период для этой организации закончился.
            Выберите тариф — данные всех объектов сохранены и ждут оплаты.
          </p>
        </div>

        <div className="space-y-2 mb-5">
          {PLANS.map((p) => (
            <div
              key={p.id}
              className={`flex items-center justify-between rounded-md border bg-white px-4 py-3 ${
                p.highlight ? 'border-[#0F2B4A] border-2' : 'border-border'
              }`}
            >
              <div>
                <p className="font-semibold text-sm">{p.name}</p>
                <p className="text-xs text-muted-foreground">{p.target}</p>
              </div>
              <p className="text-sm font-mono font-semibold text-[#0F2B4A] whitespace-nowrap">
                {planPriceLabel(p)}
              </p>
            </div>
          ))}
        </div>

        {/* Автопродление: видим только когда есть сохранённая карта.
            Отписка — один клик, без звонков и писем (закон о подписках). */}
        {hasSavedMethod && (
          <div className="flex items-center justify-between rounded-md border border-border bg-white px-4 py-3 mb-5">
            <div className="pr-3">
              <p className="text-sm font-semibold">Автопродление каждый месяц</p>
              <p className="text-xs text-muted-foreground">
                {autoRenew
                  ? 'Списание по сохранённой карте раз в месяц. Отключите — списаний не будет.'
                  : 'Отключено: оплату продлеваете вручную.'}
              </p>
            </div>
            <Button
              type="button"
              variant={autoRenew ? 'outline' : 'default'}
              size="sm"
              className={`shrink-0 h-9 ${autoRenew ? '' : 'bg-[#0F2B4A] hover:bg-[#173A61] text-white'}`}
              disabled={busy}
              onClick={() => void toggleAutoRenew()}
            >
              {autoRenew ? <Check className="w-4 h-4 mr-1 text-emerald-600" /> : <X className="w-4 h-4 mr-1" />}
              {autoRenew ? 'Включено' : 'Отключено'}
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <Button
            onClick={() => void startPayment()}
            disabled={checking}
            className="w-full h-[52px] text-base font-semibold bg-[#0F2B4A] hover:bg-[#173A61] text-white"
          >
            {checking ? <Loader2 className="w-5 h-5 animate-spin" /> : <CreditCard className="w-5 h-5" />}
            Оформить подписку
          </Button>
          <Button
            variant="outline"
            onClick={() => void recheck()}
            disabled={checking}
            className="w-full h-[52px]"
          >
            <RefreshCw className="w-4 h-4" />
            Я оплатил — проверить ещё раз
          </Button>
          <Button
            variant="ghost"
            onClick={() => void signOut()}
            className="w-full h-[44px] text-muted-foreground"
          >
            <LogOut className="w-4 h-4" />
            Выйти
          </Button>
        </div>

        <p className="mt-4 text-xs text-muted-foreground text-center">
          Оплата картой, SberPay, Mir Pay или СБП через ЮKassa. Чек приходит на e-mail.
          Первая оплата сохраняет карту — дальше продление автоматическое, пока не отключите.
        </p>

        <footer className="mt-4 text-center text-xs text-muted-foreground">
          <span className="font-mono uppercase tracking-[0.14em]">
            MPWA · оплата картой и СБП · 152-ФЗ
          </span>
        </footer>
      </div>
    </main>
  )
}
