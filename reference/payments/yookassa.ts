// ============================================================
//  Клиент ЮKassa (основной канал оплаты подписки МОНТАЖ).
//  Документация: https://yookassa.ru/developers/payments/quick-start
//  Ключи: настройки в БД (экран «Интеграции»: yk_shop_id /
//  yk_secret_key) либо YOOKASSA_SHOP_ID / YOOKASSA_SECRET_KEY
//  в .env.production (личный кабинет ЮKassa → Настройки → Магазин).
//  Чек 54-ФЗ: передаём Receipt с vat_code=1 (без НДС),
//  payment_subject=service, payment_mode=full_payment; чек
//  доставляет ЮKassa на email плательщика автоматически.
//  Безопасность webhook: уведомление НЕ считается истиной —
//  платёж перепроверяется запросом GET /v3/payments/{id} с нашими
//  ключами (официальная рекомендация ЮKassa), активация идемпотентна.
//  Без ключей система работает в ДЕМО-режиме: платёж имитируется,
//  деньги не движутся.
// ============================================================

import { randomUUID } from 'crypto'
import { db } from '@/lib/db'
import { getPlan } from '@/lib/plans'
import { getSetting, INTEGRATION_KEYS } from '@/lib/app-settings'

const API_URL = process.env.YOOKASSA_API_URL || 'https://api.yookassa.ru/v3'

export interface YkConfig {
  shopId: string
  secretKey: string
  source: 'db' | 'env'
}

/** Конфиг ЮKassa: БД (экран «Интеграции») → env. null = демо-режим */
export async function getYkConfig(): Promise<YkConfig | null> {
  const [dbShop, dbSecret] = await Promise.all([
    getSetting(INTEGRATION_KEYS.ykShopId),
    getSetting(INTEGRATION_KEYS.ykSecretKey),
  ])
  const shopId = dbShop || process.env.YOOKASSA_SHOP_ID?.trim() || ''
  const secretKey = dbSecret || process.env.YOOKASSA_SECRET_KEY?.trim() || ''
  if (!shopId || !secretKey) return null
  return { shopId, secretKey, source: dbShop && dbSecret ? 'db' : 'env' }
}

export async function isYkConfigured(): Promise<boolean> {
  return (await getYkConfig()) !== null
}

function authHeader(cfg: YkConfig): string {
  return `Basic ${Buffer.from(`${cfg.shopId}:${cfg.secretKey}`).toString('base64')}`
}

/** Цена «1234.50» — строка с двумя знаками, как требует API ЮKassa */
function amountValue(rub: number): string {
  return (Math.round(rub * 100) / 100).toFixed(2)
}

export interface YkCreateResult {
  paymentId: string
  paymentUrl: string | null
  status: string
}

/**
 * POST /v3/payments — создать платёж с редиректом на страницу ЮKassa
 * (карта, SberPay, Mir Pay, СБП — способы включены в личном кабинете).
 * Idempotence-Key обязателен: при повторе вернётся тот же платёж.
 * Чек 54-ФЗ кладётся в Receipt (vat_code 1 — без НДС; налоговый режим
 * магазина настраивается в ЛК ЮKassa).
 */
export async function ykCreatePayment(opts: {
  orderId: string
  amountRub: number
  description: string
  returnUrl: string
  customerEmail: string
  metadata?: Record<string, string>
  /** true — сохранить способ оплаты (для ежемесячных автоплатежей) */
  saveMethod?: boolean
}): Promise<YkCreateResult> {
  const cfg = await getYkConfig()
  if (!cfg) throw new Error('ЮKassa не подключена (нет ключей)')

  const body: Record<string, unknown> = {
    amount: { value: amountValue(opts.amountRub), currency: 'RUB' },
    capture: true, // одностадийная оплата
    confirmation: { type: 'redirect', return_url: opts.returnUrl },
    description: opts.description.slice(0, 128),
    metadata: { orderId: opts.orderId, ...(opts.metadata ?? {}) },
    receipt: {
      items: [
        {
          description: opts.description.slice(0, 128),
          quantity: '1.00',
          amount: { value: amountValue(opts.amountRub), currency: 'RUB' },
          vat_code: 1, // без НДС
          payment_subject: 'service',
          payment_mode: 'full_payment',
        },
      ],
    },
  }
  if (opts.customerEmail) {
    ;(body.receipt as Record<string, unknown>)['customer'] = { email: opts.customerEmail }
  }
  // Сохранение способа оплаты: после успешной оплаты вернётся
  // payment_method.id — на нём потом делаем автосписание раз в месяц.
  if (opts.saveMethod) {
    body.save = true
  }

  const res = await fetch(`${API_URL}/payments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotence-Key': randomUUID(),
      Authorization: authHeader(cfg),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const data = (await res.json()) as {
    id?: string
    status?: string
    confirmation?: { confirmation_url?: string }
    description?: string
    type?: string
  }
  if (!res.ok || !data.id) {
    const detail = (data as unknown as { description?: string }).description || `HTTP ${res.status}`
    throw new Error(`ЮKassa: не удалось создать платёж (${detail})`)
  }
  return {
    paymentId: data.id,
    paymentUrl: data.confirmation?.confirmation_url ?? null,
    status: data.status ?? 'pending',
  }
}

/** GET /v3/payments/{id} — статус платежа (используем для опроса и проверки webhook) */
export async function ykGetPayment(paymentId: string): Promise<{
  id: string
  status: string
  paid: boolean
  metadata: Record<string, string> | null
  paymentMethodId: string | null
  paymentMethodSaved: boolean
}> {
  const cfg = await getYkConfig()
  if (!cfg) throw new Error('ЮKassa не подключена (нет ключей)')
  const res = await fetch(`${API_URL}/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authHeader(cfg) },
    signal: AbortSignal.timeout(15000),
  })
  const data = (await res.json()) as {
    id?: string
    status?: string
    paid?: boolean
    metadata?: Record<string, string>
    description?: string
    payment_method?: { id?: string; saved?: boolean }
  }
  if (!res.ok || !data.id) {
    throw new Error(`ЮKassa: не удалось получить платёж ${paymentId}`)
  }
  return {
    id: data.id,
    status: data.status ?? 'pending',
    paid: data.paid === true,
    metadata: data.metadata ?? null,
    paymentMethodId: data.payment_method?.id ?? null,
    paymentMethodSaved: data.payment_method?.saved === true,
  }
}

/** Маппинг статусов ЮKassa → наши статусы платежа */
export function mapYkStatus(s: string): 'pending' | 'paid' | 'canceled' {
  if (s === 'succeeded') return 'paid'
  if (s === 'canceled') return 'canceled'
  return 'pending' // pending / waiting_for_capture
}

/**
 * Идемпотентное подтверждение платежа ЮKassa:
 * подписка → продлить subscriptionUntil на 30 дней и сменить план.
 * Возвращает true, если подтверждение применилось (не дубль).
 */
export async function confirmYkPayment(ykRowId: string, via: string): Promise<boolean> {
  const yk = await db.ykPayment.findUnique({ where: { id: ykRowId } })
  if (!yk || yk.status === 'paid') return false

  const claimed = await db.ykPayment.updateMany({
    where: { id: ykRowId, status: { not: 'paid' } },
    data: { status: 'paid' },
  })
  if (claimed.count === 0) return false

  if (yk.purpose === 'subscription' && yk.planId && getPlan(yk.planId)) {
    const company = await db.company.findUnique({ where: { id: yk.companyId } })
    const base =
      company?.subscriptionUntil && company.subscriptionUntil > new Date()
        ? company.subscriptionUntil
        : new Date()
    const until = new Date(base)
    until.setDate(until.getDate() + 30)
    await db.company.update({
      where: { id: yk.companyId },
      data: {
        subscriptionPlan: yk.planId,
        subscriptionUntil: until,
        // Запоминаем сохранённый способ оплаты для следующего автосписания
        ...(yk.paymentMethodId ? { ykPaymentMethodId: yk.paymentMethodId } : {}),
      },
    })

    const director = await db.user.findFirst({
      where: { companyId: yk.companyId, role: 'director', isActive: true },
      orderBy: { createdAt: 'asc' },
    })
    if (director) {
      const plan = getPlan(yk.planId)
      await db.notification.create({
        data: {
          userId: director.id,
          type: 'subscription_paid',
          title: 'Тариф оплачен',
          body: `Тариф «${plan?.name ?? yk.planId}» активен до ${until.toLocaleDateString('ru-RU')} · ${via}`,
        },
      })
    }
  }
  return true
}

/**
 * POST /v3/payments без confirmation — автосписание по сохранённому
 * способу оплаты (рекуррентный платёж: платить пользователь не должен,
 * деньги списываются сами). Чек 54-ФЗ прилагается так же, как к
 * обычному платежу. Статус обычно 'succeeded' приходит сразу.
 */
export async function ykChargeRecurring(opts: {
  orderId: string
  amountRub: number
  description: string
  customerEmail: string
  paymentMethodId: string
  metadata?: Record<string, string>
}): Promise<YkCreateResult & { paymentMethodId: string | null }> {
  const cfg = await getYkConfig()
  if (!cfg) throw new Error('ЮKassa не подключена (нет ключей)')

  const body: Record<string, unknown> = {
    amount: { value: amountValue(opts.amountRub), currency: 'RUB' },
    capture: true,
    // Рекуррентный платёж: confirmation не нужен, списание по сохранённому методу
    payment_method_id: opts.paymentMethodId,
    description: opts.description.slice(0, 128),
    metadata: { orderId: opts.orderId, ...(opts.metadata ?? {}) },
    receipt: {
      items: [
        {
          description: opts.description.slice(0, 128),
          quantity: '1.00',
          amount: { value: amountValue(opts.amountRub), currency: 'RUB' },
          vat_code: 1,
          payment_subject: 'service',
          payment_mode: 'full_payment',
        },
      ],
    },
  }
  if (opts.customerEmail) {
    ;(body.receipt as Record<string, unknown>)['customer'] = { email: opts.customerEmail }
  }

  const res = await fetch(`${API_URL}/payments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotence-Key': randomUUID(),
      Authorization: authHeader(cfg),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const data = (await res.json()) as {
    id?: string
    status?: string
    confirmation?: { confirmation_url?: string }
    description?: string
    payment_method?: { id?: string }
  }
  if (!res.ok || !data.id) {
    const detail = (data as unknown as { description?: string }).description || `HTTP ${res.status}`
    throw new Error(`ЮKassa: автосписание не прошло (${detail})`)
  }
  return {
    paymentId: data.id,
    paymentUrl: data.confirmation?.confirmation_url ?? null,
    status: data.status ?? 'pending',
    paymentMethodId: data.payment_method?.id ?? null,
  }
}

export interface AutoRenewResult {
  renewed: boolean  // подписка продлена
  pending: boolean  // платёж создан, ждём подтверждения банка
  skipped: 'active' | 'autorenew-off' | 'no-method' | 'no-keys' | 'recent-attempt' | null
  error?: string
}

/**
 * Ежемесячное автосписание, пока пользователь не отписался:
 * компания просрочена + есть сохранённый способ оплаты + включено
 * автопродление → списываем цену текущего тарифа за 30 дней и
 * продлеваем подписку (идемпотентно, через confirmYkPayment).
 * Защита от гонок: не чаще одной попытки в час на компанию.
 * Вызывается при входе (/api/auth/me) и с экрана оплаты.
 */
export async function tryAutoRenew(companyId: string, via: string): Promise<AutoRenewResult> {
  const company = await db.company.findUnique({ where: { id: companyId } })
  if (!company) return { renewed: false, pending: false, skipped: null, error: 'company not found' }
  if (company.subscriptionUntil && company.subscriptionUntil > new Date()) {
    return { renewed: false, pending: false, skipped: 'active' }
  }
  if (!company.subscriptionAutoRenew) {
    return { renewed: false, pending: false, skipped: 'autorenew-off' }
  }
  if (!company.ykPaymentMethodId) {
    return { renewed: false, pending: false, skipped: 'no-method' }
  }
  const cfg = await getYkConfig()
  if (!cfg) return { renewed: false, pending: false, skipped: 'no-keys' }

  const plan = getPlan(company.subscriptionPlan) ?? getPlan('start')
  const amount = plan?.priceFrom ?? 790
  const description = `Автопродление МОНТАЖ · тариф «${plan?.name ?? company.subscriptionPlan}» · 30 дней`

  const recent = await db.ykPayment.findFirst({
    where: { companyId, isRecurring: true, createdAt: { gt: new Date(Date.now() - 3600_000) } },
    select: { id: true, status: true },
  })
  if (recent) {
    if (recent.status === 'pending') return { renewed: false, pending: true, skipped: null }
    return { renewed: false, pending: false, skipped: 'recent-attempt' }
  }

  const oid = `MPWA-Y-R-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  const row = await db.ykPayment.create({
    data: {
      companyId,
      purpose: 'subscription',
      planId: company.subscriptionPlan,
      amount,
      description,
      orderId: oid,
      status: 'pending',
      paymentMethodId: company.ykPaymentMethodId,
      isRecurring: true,
      demo: false,
    },
  })

  try {
    const director = await db.user.findFirst({
      where: { companyId, role: 'director', isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { email: true },
    })
    const charge = await ykChargeRecurring({
      orderId: oid,
      amountRub: amount,
      description,
      customerEmail: director?.email ?? '',
      paymentMethodId: company.ykPaymentMethodId,
      metadata: { orderId: oid, planId: company.subscriptionPlan, ykRowId: row.id },
    })
    await db.ykPayment.update({
      where: { id: row.id },
      data: {
        paymentId: charge.paymentId,
        ...(charge.paymentMethodId ? { paymentMethodId: charge.paymentMethodId } : {}),
      },
    })
    if (charge.status === 'succeeded') {
      await confirmYkPayment(row.id, `автопродление (${via})`)
      return { renewed: true, pending: false, skipped: null }
    }
    if (charge.status === 'canceled') {
      await db.ykPayment.update({ where: { id: row.id }, data: { status: 'canceled' } })
      return { renewed: false, pending: false, skipped: null, error: 'Банк отклонил автоплатёж — оплатите вручную' }
    }
    // pending: подтверждение придёт webhook'ом или догонит опрос состояния
    return { renewed: false, pending: true, skipped: null }
  } catch (e) {
    await db.ykPayment.update({ where: { id: row.id }, data: { status: 'canceled' } }).catch(() => {})
    return {
      renewed: false,
      pending: false,
      skipped: null,
      error: e instanceof Error ? e.message : 'ЮKassa недоступна',
    }
  }
}
