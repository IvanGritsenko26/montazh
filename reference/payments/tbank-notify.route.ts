import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { calcToken, confirmTBankPayment, getTBankConfig, tokenEquals } from '@/lib/tbank'

// POST /api/payments/tbank/notify — webhook Т-Банка (публичный, без сессии).
// Порядок обработки — как в рабочем вебхуке Т-Кассы ЛюменТендера
// (obschetchik/routers/billing.py), менять нельзя:
//   1. подпись (Token) — ДО чтения Status/Amount как факта;
//      невалидная подпись → 400 (НЕ подтверждаем доставку поддельного
//      запроса — это не банк, повторов не боимся);
//   2. платёж должен существовать (создан ЭТИМ сервисом через Init) —
//      неизвестный OrderId/PaymentId → «OK», но подписка НЕ применяется
//      (4xx заставил бы банк вечно ретраить безнадёжное уведомление);
//   3. сумма уведомления сверяется с суммой заказа — «CONFIRMED» на
//      чужую сумму применён не будет; расхождение не понижает статус
//      уже оплаченного платежа;
//   4. идемпотентность — повторный вебхук не продлевает подписку второй
//      раз (confirmTBankPayment забирает подтверждение атомарным claim).
// Ответ при валидной подписи — ВСЕГДА ровно "OK" текстом (протокол:
// любой другой ответ банк читает как «не доставлено» и ретраит),
// независимо от статуса. Body может прийти JSON или form-urlencoded.

export async function POST(request: Request) {
  const contentType = request.headers.get('content-type') || ''
  let payload: Record<string, unknown>

  try {
    if (contentType.includes('application/json')) {
      payload = (await request.json()) as Record<string, unknown>
    } else {
      const text = await request.text()
      payload = Object.fromEntries(new URLSearchParams(text))
    }
  } catch {
    return new Response('BAD_REQUEST', { status: 400 })
  }

  const token = typeof payload.Token === 'string' ? payload.Token : ''
  if (!token) return new Response('BAD_REQUEST', { status: 400 })

  const cfg = await getTBankConfig()
  // Без ключей подпись проверить нельзя — как в рабочем клиенте Т-Кассы:
  // любая непроверяемая подпись → 400, никогда не «OK»
  if (!cfg) return new Response('FORBIDDEN', { status: 400 })

  // Подпись: пересчитываем из полученных полей + Password, сравниваем
  // безопасно по времени. Уведомление от чужого терминала отклоняем.
  if (
    String(payload.TerminalKey ?? '') !== cfg.terminalKey ||
    !tokenEquals(calcToken(payload, cfg.password), token)
  ) {
    console.error('[tbank/notify] подпись не совпала — уведомление отклонено')
    return new Response('FORBIDDEN', { status: 400 })
  }

  const paymentId = String(payload.PaymentId ?? '')
  const status = String(payload.Status ?? '')
  const success = payload.Success === true || payload.Success === 'true'
  const amountIn = Number(payload.Amount ?? NaN)

  // Ищем платёж по PaymentId Т-Банка либо по нашему OrderId
  const tbp = paymentId
    ? await db.tBankPayment.findFirst({ where: { paymentId } })
    : await db.tBankPayment.findFirst({ where: { orderId: String(payload.OrderId ?? '') } })

  if (tbp) {
    // Сверка суммы — до применения: платёж на другую сумму подтверждать нельзя.
    // По уже оплаченному статус не понижаем (банк может прислать возврат
    // с суммой возврата — это не повод трогать продлённую подписку).
    const expectedKopecks = Math.round(Number(tbp.amount) * 100)
    const amountMismatch = Number.isFinite(amountIn) && amountIn !== expectedKopecks
    if (success && status === 'CONFIRMED') {
      if (amountMismatch && tbp.status !== 'paid') {
        console.error(
          `[tbank/notify] НЕСОВПАДЕНИЕ СУММЫ order=${tbp.orderId} ожидалось=${expectedKopecks} получено=${amountIn} — подписка НЕ применена`
        )
      } else {
        await confirmTBankPayment(tbp.id, 'Т-Банк (webhook)')
      }
    } else if ((status === 'REJECTED' || status === 'CANCELED') && tbp.status === 'pending') {
      await db.tBankPayment.update({ where: { id: tbp.id }, data: { status: 'canceled' } })
    }
  }

  // Т-Банк ждёт ровно "OK"
  return new Response('OK', { status: 200, headers: { 'Content-Type': 'text/plain' } })
}
