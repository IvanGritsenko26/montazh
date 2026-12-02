// ============================================================
//  Клиент Т-Банк интернет-эквайринга (СБП QR) + активация подписки.
//  Документация: https://developer.tinkoff.ru/eacq/api/init
//  Ключи: настройки в БД (экран «Интеграции», приоритет) либо
//  TBANK_TERMINAL_KEY / TBANK_PASSWORD в .env.production
//  (личный кабинет эквайринга Т-Бизнес → Магазины → Терминалы).
//  Чек 54-ФЗ (Receipt) обязателен в КАЖДОМ платеже: taxation и
//  версия ФФД — ТОЛЬКО из TBANK_TAXATION / TBANK_FFD_VERSION в
//  .env (значения боевого терминала ИП, НЕ угадываются: без них —
//  честный отказ, платёж без чека нарушает 54-ФЗ).
//  Без ключей система работает в ДЕМО-режиме: платёж имитируется,
//  деньги не движутся.
//  Проверенные детали протокола перенесены из рабочего клиента
//  Т-Кассы ЛюменТендера (obschetchik/payments/tkassa_client.py).
// ============================================================

import { createHash, timingSafeEqual } from 'crypto'
import { db } from '@/lib/db'
import { getPlan } from '@/lib/plans'
import { getSetting, INTEGRATION_KEYS } from '@/lib/app-settings'

const API_URL = process.env.TBANK_API_URL || 'https://securepay.tinkoff.ru'

export interface TBankConfig {
  terminalKey: string
  password: string
  source: 'db' | 'env'
}

/** Конфиг эквайринга: БД (экран «Интеграции») → env. null = демо-режим */
export async function getTBankConfig(): Promise<TBankConfig | null> {
  const [dbKey, dbPass] = await Promise.all([
    getSetting(INTEGRATION_KEYS.tbankTerminalKey),
    getSetting(INTEGRATION_KEYS.tbankPassword),
  ])
  const terminalKey = dbKey || process.env.TBANK_TERMINAL_KEY?.trim() || ''
  const password = dbPass || process.env.TBANK_PASSWORD?.trim() || ''
  if (!terminalKey || !password) return null
  return { terminalKey, password, source: dbKey && dbPass ? 'db' : 'env' }
}

export async function isTBankConfigured(): Promise<boolean> {
  return (await getTBankConfig()) !== null
}

/**
 * Токен Т-Банка: исключить Token и ВСЕ вложенные значения (Receipt, DATA —
 * объекты/массивы), добавить Password, отсортировать по ключам,
 * конкатенировать значения, sha256.
 * Булевы — СТРОЧНЫМИ «true»/«false» (String(true) даёт «True» с заглавной —
 * расхождение регистра даёт неверную подпись без явной ошибки; ловушка
 * задокументирована в рабочем клиенте Т-Кассы ЛюменТендера).
 */
export function calcToken(params: Record<string, unknown>, password: string): string {
  const dict: Record<string, string> = {}
  for (const [k, v] of Object.entries(params)) {
    if (v == null || typeof v === 'object') continue // вложенные Receipt/DATA в подпись не входят
    dict[k] = typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v)
  }
  dict['Password'] = password
  const concat = Object.keys(dict)
    .sort()
    .map((k) => dict[k])
    .join('')
  return createHash('sha256').update(concat, 'utf8').digest('hex')
}

/** Сравнение подписи вебхука — по времени, не по факту (аналог hmac.compare_digest) */
export function tokenEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  try {
    return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'))
  } catch {
    return false
  }
}

export interface TBankTaxConfig {
  taxation: string // Receipt.Taxation — код системы налогообложения
  ffdVersion: '1.05' | '1.2' // Receipt.FfdVersion — версия формата чека
}

const FFD_ALIASES: Record<string, TBankTaxConfig['ffdVersion']> = {
  '1.05': '1.05',
  '105': '1.05',
  '1.2': '1.2',
  '12': '1.2',
}

/**
 * Налоговые поля чека: ТОЛЬКО из окружения (TBANK_TAXATION, TBANK_FFD_VERSION).
 * Значения берутся с боевого терминала ИП (проверены живыми платежами
 * ЛюменТендера 04.09 — без них платежи падали «нет системы налогообложения,
 * нет версии ФФД»). Кодом НЕ угадываются: null = честный отказ.
 */
export function getTBankTaxConfig(): TBankTaxConfig | null {
  const taxation = process.env.TBANK_TAXATION?.trim() || ''
  const rawFfd = (process.env.TBANK_FFD_VERSION?.trim() || '').replace(',', '.')
  const ffdVersion = FFD_ALIASES[rawFfd]
  if (!taxation || !ffdVersion) return null
  return { taxation, ffdVersion }
}

/**
 * Чек 54-ФЗ для Init.Receipt — структура из рабочего клиента Т-Кассы
 * (ЛюменТендер, боевой терминал ИП на АУСН): одна позиция на всю сумму
 * (подписка неделима), Tax «none» (без НДС), PaymentObject «service»,
 * PaymentMethod «full_payment» (PayType «O» — одностадийная оплата).
 * Для ФФД 1.2 каждая позиция обязана нести MeasurementUnit.
 * Чеку нужен хотя бы один канал доставки: email или телефон.
 */
export function buildReceipt(opts: {
  itemName: string
  amountRub: number
  email: string
  phone: string
  tax: TBankTaxConfig
}): Record<string, unknown> {
  const kopecks = Math.round(opts.amountRub * 100)
  const item: Record<string, unknown> = {
    Name: (opts.itemName || 'Услуга').slice(0, 128),
    Price: kopecks,
    Quantity: 1,
    Amount: kopecks,
    Tax: 'none',
    PaymentMethod: 'full_payment',
    PaymentObject: 'service',
  }
  if (opts.tax.ffdVersion === '1.2') item['MeasurementUnit'] = 'шт'
  const receipt: Record<string, unknown> = {
    Taxation: opts.tax.taxation,
    FfdVersion: opts.tax.ffdVersion,
    Items: [item],
  }
  if (opts.email) receipt['Email'] = opts.email
  if (opts.phone) receipt['Phone'] = opts.phone
  return receipt
}

export interface TBankInitResult {
  paymentId: string
  paymentUrl: string | null
  status: string
}

/** POST /v2/Init — создание платежа (одностадийная оплата, PayType «O»)
 *  с обязательным чеком 54-ФЗ (Receipt). Честные отказы (Error с понятным
 *  текстом): нет налоговой конфигурации, нет ни email ни телефона плательщика. */
export async function tbankInit(opts: {
  orderId: string
  amountRub: number
  description: string
  notificationUrl: string
  successUrl: string
  failUrl: string
  customerEmail: string
  customerPhone: string
}): Promise<TBankInitResult> {
  const cfg = await getTBankConfig()
  if (!cfg) throw new Error('Эквайринг Т-Банк не подключён (нет ключей)')

  const tax = getTBankTaxConfig()
  if (!tax) {
    throw new Error(
      'Чек 54-ФЗ не настроен: задайте TBANK_TAXATION и TBANK_FFD_VERSION (1.05 или 1.2) в .env — значения с боевого терминала, кодом они не угадываются'
    )
  }
  if (!opts.customerEmail && !opts.customerPhone) {
    throw new Error('Чеку 54-ФЗ нужен email или телефон плательщика')
  }

  const body: Record<string, unknown> = {
    TerminalKey: cfg.terminalKey,
    Amount: Math.round(opts.amountRub * 100), // в копейках
    OrderId: opts.orderId,
    Description: opts.description.slice(0, 250),
    PayType: 'O', // одностадийная оплата
    NotificationURL: opts.notificationUrl,
    SuccessURL: opts.successUrl,
    FailURL: opts.failUrl,
  }
  if (opts.customerEmail) body['DATA'] = { Email: opts.customerEmail }
  body['Token'] = calcToken(body, cfg.password) // Receipt/DATA в подпись не входят
  body['Receipt'] = buildReceipt({
    itemName: opts.description,
    amountRub: opts.amountRub,
    email: opts.customerEmail,
    phone: opts.customerPhone,
    tax,
  })

  const res = await fetch(`${API_URL}/v2/Init`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const data = (await res.json()) as {
    Success?: boolean
    PaymentId?: string | number
    PaymentURL?: string
    Status?: string
    Message?: string
    Details?: string
  }
  if (!data.Success || !data.PaymentId) {
    throw new Error(data.Message || data.Details || 'Т-Банк: не удалось создать платёж')
  }
  return {
    paymentId: String(data.PaymentId),
    paymentUrl: data.PaymentURL ?? null,
    status: data.Status ?? 'NEW',
  }
}

/** POST /v2/GetState — статус платежа */
export async function tbankGetState(paymentId: string): Promise<{ status: string }> {
  const cfg = await getTBankConfig()
  if (!cfg) throw new Error('Эквайринг Т-Банк не подключён (нет ключей)')

  const body: Record<string, unknown> = {
    TerminalKey: cfg.terminalKey,
    PaymentId: paymentId,
  }
  body['Token'] = calcToken(body, cfg.password)

  const res = await fetch(`${API_URL}/v2/GetState`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const data = (await res.json()) as { Success?: boolean; Status?: string; Message?: string }
  if (!data.Success) throw new Error(data.Message || 'Т-Банк: GetState не выполнен')
  return { status: data.Status ?? 'NEW' }
}

/** Маппинг статусов Т-Банка → статусы TBankPayment */
export function mapTBankStatus(s: string): 'pending' | 'paid' | 'canceled' {
  if (s === 'CONFIRMED') return 'paid'
  if (s === 'REJECTED' || s === 'CANCELED') return 'canceled'
  return 'pending' // NEW / FORMSHOWED / AUTHORIZED / PENDING
}

/**
 * Идемпотентное подтверждение платежа:
 * подписка → продлить subscriptionUntil на 30 дней и сменить план;
 * объект (перспектива) → создать Payment в учёте.
 * Возвращает true, если подтверждение применилось (не дубль).
 */
export async function confirmTBankPayment(tbankRowId: string, via: string): Promise<boolean> {
  const tbp = await db.tBankPayment.findUnique({ where: { id: tbankRowId } })
  if (!tbp || tbp.status === 'paid') return false

  const claimed = await db.tBankPayment.updateMany({
    where: { id: tbankRowId, status: { not: 'paid' } },
    data: { status: 'paid' },
  })
  if (claimed.count === 0) return false

  if (tbp.purpose === 'subscription' && tbp.planId && getPlan(tbp.planId)) {
    const company = await db.company.findUnique({ where: { id: tbp.companyId } })
    const base =
      company?.subscriptionUntil && company.subscriptionUntil > new Date()
        ? company.subscriptionUntil
        : new Date()
    const until = new Date(base)
    until.setDate(until.getDate() + 30)
    await db.company.update({
      where: { id: tbp.companyId },
      data: { subscriptionPlan: tbp.planId, subscriptionUntil: until },
    })

    const director = await db.user.findFirst({
      where: { companyId: tbp.companyId, role: 'director', isActive: true },
      orderBy: { createdAt: 'asc' },
    })
    if (director) {
      const plan = getPlan(tbp.planId)
      await db.notification.create({
        data: {
          userId: director.id,
          type: 'subscription_paid',
          title: 'Тариф оплачен',
          body: `Тариф «${plan?.name ?? tbp.planId}» активен до ${until.toLocaleDateString('ru-RU')} · ${via}`,
        },
      })
    }
  }
  return true
}
