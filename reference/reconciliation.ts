import { db } from '@/lib/db'

// ============================================================
//  Reconciliation view — ядро бизнес-логики спеки:
//  «По каждой позиции ведомости показывать 4 числа и остаток»
//    1. Объём по договору  = EstimateItem.quantityPlanned
//    2. Оплачено           = Σ Payment (деньги) по этапу позиции
//    3. Поставлено         = Σ SupplyInvoice.items (количество)
//    4. Выполнено          = Σ WorkAct.itemsSnapshot (количество)
//    5. Остаток            = договор − выполнено
//  Светофор: green = выполнено/OK, yellow = в процессе, red = перерасход.
// ============================================================

export interface ReconciliationRow {
  id: string
  name: string
  unit: string
  type: string
  status: string
  byContract: number
  paid: number | null      // ₽; null — позиция не привязана к этапу
  delivered: number
  completed: number
  remainder: number
  totalPlanned: number     // ₽ = quantityPlanned × unitPrice
  stageId: string | null
  stageName: string | null
  stageStatus: string | null
  trafficLight: 'green' | 'yellow' | 'red' | 'gray'
}

export interface ObjectTotals {
  totalPlanned: number     // Σ позиций, ₽
  totalPaid: number        // Σ подтверждённых платежей, ₽
  itemsTotal: number
  itemsCompleted: number
  contractAmount: number | null
  contractNumber: string | null
  contractStatus: string | null
}

interface InvoiceItem { name: string; quantity: number; unit?: string; price?: number }
interface ActItem { estimateItemId: string; name: string; unit: string; quantity: number; unitPrice: number; total: number }

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

export async function getReconciliation(objectId: string): Promise<{
  rows: ReconciliationRow[]
  totals: ObjectTotals
  stages: StageInfo[]
}> {
  const [items, payments, invoices, acts, stages, contracts] = await Promise.all([
    db.estimateItem.findMany({ where: { objectId }, orderBy: { createdAt: 'asc' } }),
    db.payment.findMany({ where: { objectId, status: 'confirmed' } }),
    db.supplyInvoice.findMany({
      where: { objectId, status: { in: ['delivered', 'accepted'] } },
      include: { materialRequest: { select: { estimateItemId: true } } },
    }),
    db.workAct.findMany({ where: { objectId, status: { not: 'draft' } } }),
    db.stage.findMany({ where: { objectId }, orderBy: { sequenceNumber: 'asc' } }),
    db.contract.findMany({ where: { objectId } }),
  ])

  // 2. Оплачено — по этапам, в деньгах
  const paidByStage = new Map<string, number>()
  for (const p of payments) {
    if (!p.stageId) continue
    paidByStage.set(p.stageId, (paidByStage.get(p.stageId) ?? 0) + num(p.amount))
  }

  // 3. Поставлено — позиции из накладных (JSON), матч по заявке позиции
  //    (MaterialRequest.estimateItemId) либо по нормализованному имени
  const deliveredByItem = new Map<string, number>()
  for (const inv of invoices) {
    let invItems: InvoiceItem[] = []
    try { invItems = JSON.parse(inv.items || '[]') } catch { invItems = [] }
    for (const it of invItems) {
      const key = inv.materialRequest?.estimateItemId ?? `name:${normalizeName(it.name ?? '')}`
      deliveredByItem.set(key, (deliveredByItem.get(key) ?? 0) + num(it.quantity))
    }
  }

  // 4. Выполнено — снимки позиций из актов (структура задана в SPEC_REVIEW п.8)
  const completedByItem = new Map<string, number>()
  for (const act of acts) {
    let actItems: ActItem[] = []
    try { actItems = JSON.parse(act.itemsSnapshot || '[]') } catch { actItems = [] }
    for (const it of actItems) {
      if (!it.estimateItemId) continue
      completedByItem.set(it.estimateItemId, (completedByItem.get(it.estimateItemId) ?? 0) + num(it.quantity))
    }
  }

  const stageById = new Map(stages.map(s => [s.id, s]))

  const rows: ReconciliationRow[] = items.map(item => {
    const byContract = num(item.quantityPlanned)
    const completedQty = completedByItem.get(item.id) ?? 0
    const delivered = deliveredByItem.get(item.id)
      ?? deliveredByItem.get(`name:${normalizeName(item.name)}`) ?? 0
    const remainder = byContract - completedQty
    const stage = item.stageId ? stageById.get(item.stageId) : undefined

    // Светофор (цветовое кодирование спеки)
    let trafficLight: ReconciliationRow['trafficLight'] = 'gray'
    if (remainder < 0) trafficLight = 'red'               // перерасход
    else if (remainder <= 0 && completedQty > 0) trafficLight = 'green'
    else if (completedQty > 0 || delivered > 0) trafficLight = 'yellow'

    return {
      id: item.id,
      name: item.name,
      unit: item.unit,
      type: item.type,
      status: item.status,
      byContract,
      paid: item.stageId ? (paidByStage.get(item.stageId) ?? 0) : null,
      delivered,
      completed: completedQty,
      remainder,
      totalPlanned: byContract * num(item.unitPrice),
      stageId: item.stageId,
      stageName: stage?.name ?? null,
      stageStatus: stage?.status ?? null,
      trafficLight,
    }
  })

  const contract = contracts.find(c => c.status !== 'draft') ?? contracts[0]
  const totals: ObjectTotals = {
    totalPlanned: rows.reduce((s, r) => s + r.totalPlanned, 0),
    totalPaid: payments.reduce((s, p) => s + num(p.amount), 0),
    itemsTotal: rows.length,
    itemsCompleted: rows.filter(r => r.remainder <= 0 && r.completed > 0).length,
    contractAmount: contract ? num(contract.totalAmount) : null,
    contractNumber: contract?.number ?? null,
    contractStatus: contract?.status ?? null,
  }

  const stageInfos: StageInfo[] = stages.map(s => ({
    id: s.id,
    name: s.name,
    sequenceNumber: s.sequenceNumber,
    amountToPay: num(s.amountToPay),
    status: s.status,
    paid: paidByStage.get(s.id) ?? 0,
    worksWithoutPayment: s.worksWithoutPayment,
  }))

  return { rows, totals, stages: stageInfos }
}

export interface StageInfo {
  id: string
  name: string
  sequenceNumber: number
  amountToPay: number
  status: string
  paid: number
  worksWithoutPayment: boolean
}

/**
 * Гейт «оплата → работы» (payment_gate из спеки):
 * этап в статусе awaiting_payment блокирует начало работ,
 * пока прораб не выставит worksWithoutPayment.
 */
export function isStageLocked(stage: StageInfo): boolean {
  return stage.status === 'awaiting_payment' && !stage.worksWithoutPayment
}

/** Защита от повторного закрытия (duplicate_closure_prevention из спеки) */
export async function assertNotClosedInActs(estimateItemIds: string[]): Promise<string | null> {
  const acts = await db.workAct.findMany({
    where: { status: { not: 'draft' } },
    select: { itemsSnapshot: true, actNumber: true },
  })
  const closed = new Set<string>()
  for (const act of acts) {
    let actItems: ActItem[] = []
    try { actItems = JSON.parse(act.itemsSnapshot || '[]') } catch { actItems = [] }
    for (const it of actItems) if (it.estimateItemId) closed.add(it.estimateItemId)
  }
  for (const id of estimateItemIds) if (closed.has(id)) return id
  return null
}
