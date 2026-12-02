import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { getPublicOrigin } from '@/lib/public-origin'
import { getPlan } from '@/lib/plans'
import { isTBankConfigured, tbankInit } from '@/lib/tbank'

// POST /api/subscription/tbank/init — создать платёж тарифа (QR).
// RBAC: director. Боевой режим: вызов /v2/Init Т-Банка → PaymentURL (QR),
// в каждом платеже чек 54-ФЗ (Receipt: email/телефон плательщика,
// Taxation и ФФД — из .env, значения боевого терминала).
// Демо-режим (ключи не заданы): платёж создаётся локально с demo=true.

function orderId(): string {
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `MPWA-S-${Date.now()}-${rnd}`
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Не авторизован' }, { status: 401 })
  if (user.role !== 'director') {
    return NextResponse.json({ error: 'Тариф выбирает и оплачивает директор' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const plan = getPlan(body?.planId)
  if (!plan) return NextResponse.json({ error: 'Неизвестный тариф' }, { status: 400 })

  const description = `Подписка МОНТАЖ · тариф «${plan.name}» · 30 дней`
  const oid = orderId()
  const live = await isTBankConfigured()

  const row = await db.tBankPayment.create({
    data: {
      companyId: user.companyId,
      purpose: 'subscription',
      planId: plan.id,
      amount: plan.priceFrom,
      description,
      orderId: oid,
      status: 'pending',
      demo: !live,
    },
  })

  if (live) {
    // Публичный origin (PUBLIC_APP_URL → x-forwarded-* → nextUrl.origin):
    // за nginx nextUrl.origin даёт https://localhost:3000 — вебхуки не дойдут.
    const origin = process.env.TBANK_NOTIFY_URL
      ? process.env.TBANK_NOTIFY_URL.replace(/\/notify$/, '')
      : getPublicOrigin(request)
    try {
      const init = await tbankInit({
        orderId: oid,
        amountRub: plan.priceFrom,
        description,
        notificationUrl: `${origin}/api/payments/tbank/notify`,
        successUrl: `${origin}/?payment=success`,
        failUrl: `${origin}/?payment=fail`,
        customerEmail: user.email,
        customerPhone: user.phone || '',
      })
      await db.tBankPayment.update({
        where: { id: row.id },
        data: { paymentId: init.paymentId, paymentUrl: init.paymentUrl },
      })
      return NextResponse.json({
        id: row.id,
        demo: false,
        amount: plan.priceFrom,
        planId: plan.id,
        paymentUrl: init.paymentUrl,
      })
    } catch (e) {
      await db.tBankPayment.update({ where: { id: row.id }, data: { status: 'canceled' } }).catch(() => {})
      const msg = e instanceof Error ? e.message : 'Т-Банк недоступен'
      return NextResponse.json({ error: msg }, { status: 502 })
    }
  }

  return NextResponse.json({
    id: row.id,
    demo: true,
    amount: plan.priceFrom,
    planId: plan.id,
    paymentUrl: null,
  })
}
