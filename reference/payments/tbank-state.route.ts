import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { isTBankConfigured, tbankGetState, mapTBankStatus, confirmTBankPayment } from '@/lib/tbank'

// GET /api/payments/tbank/[id]/state — опрос статуса QR-платежа.
// В боевом режиме синхронизируется с Т-Банком (GetState), в демо — локальный.

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Не авторизован' }, { status: 401 })
  const { id } = await params

  const tbp = await db.tBankPayment.findFirst({ where: { id, companyId: user.companyId } })
  if (!tbp) return NextResponse.json({ error: 'Платёж не найден' }, { status: 404 })

  // Демо или платежи до подключения ключей: возвращаем локальный статус
  if (tbp.demo || !tbp.paymentId || !(await isTBankConfigured())) {
    return NextResponse.json({ status: tbp.status, demo: tbp.demo, paymentUrl: tbp.paymentUrl })
  }

  try {
    const { status } = await tbankGetState(tbp.paymentId)
    const mapped = mapTBankStatus(status)

    if (mapped === 'paid' && tbp.status !== 'paid') {
      await confirmTBankPayment(tbp.id, 'Т-Банк (опрос статуса)')
      return NextResponse.json({ status: 'paid', demo: false, paymentUrl: tbp.paymentUrl })
    }
    if (mapped === 'canceled' && tbp.status === 'pending') {
      await db.tBankPayment.update({ where: { id: tbp.id }, data: { status: 'canceled' } })
      return NextResponse.json({ status: 'canceled', demo: false, paymentUrl: tbp.paymentUrl })
    }
    return NextResponse.json({ status: tbp.status === 'paid' ? 'paid' : mapped, demo: false, paymentUrl: tbp.paymentUrl })
  } catch {
    // Т-Банк недоступен — отдаём локальный статус, фронт продолжит опрос
    return NextResponse.json({ status: tbp.status, demo: false, paymentUrl: tbp.paymentUrl })
  }
}
