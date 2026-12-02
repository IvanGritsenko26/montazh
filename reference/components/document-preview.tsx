'use client'

// ============================================================
//  Печатные формы документов (document_generation из спеки):
//  КС-2 «Акт о приёмке выполненных работ», КС-3 «Справка о стоимости»,
//  УПД, М-29 «Журнал учёта материалов», Приложение №1 «Ведомость объёмов».
//  В песочнице (без python-docx/LibreOffice) формы рендерятся как HTML
//  с печатной вёрсткой A4: кнопка «Печать / Сохранить PDF» вызывает
//  window.print() — браузер сохраняет PDF (соответствует MVP без ЭЦП).
//  В проде аналогичные данные уходят в python-docx.
// ============================================================

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Printer, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { fmtDate } from '@/lib/types'

export type DocumentType = 'ks2' | 'ks3' | 'upd' | 'm29' | 'appendix'

export const DOCUMENT_TITLES: Record<DocumentType, string> = {
  ks2: 'Акт о приёмке выполненных работ (КС-2)',
  ks3: 'Справка о стоимости выполненных работ и затрат (КС-3)',
  upd: 'Универсальный передаточный документ (УПД)',
  m29: 'Журнал учёта выполнения работ и расхода материалов (М-29)',
  appendix: 'Приложение №1 к договору. Ведомость объёмов работ',
}

export interface DocSourceAct {
  id: string
  actNumber: string
  actDate: string
  totalAmount: number
  status: string
  stageName: string
  objectName: string
  customerName: string
  items: { name: string; unit: string; quantity: number; unitPrice: number; total: number }[]
}

export interface DocSourceObject {
  id: string
  name: string
  address: string
  customerName: string
  contractNumber: string | null
  contractAmount: number | null
  estimate: { name: string; unit: string; quantityPlanned: number; unitPrice: number; totalPlanned: number; type: string }[]
  materialsDelivered: { name: string; unit: string; quantity: number }[]
}

interface DocumentPreviewProps {
  docType: DocumentType
  act?: DocSourceAct | null
  object?: DocSourceObject | null
  onClose: () => void
}

export function DocumentPreview({ docType, act, object, onClose }: DocumentPreviewProps) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const company = useMemo(
    () => ({ name: 'ООО «ЭлектроМонтажСервис»', okpo: '12345678', okud: '0322005' }),
    []
  )

  if (!mounted) return null

  const title = DOCUMENT_TITLES[docType]
  const sourceName = act ? `Акт №${act.actNumber}` : object ? object.name : ''

  return createPortal(
    <div className="doc-print-portal fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm overflow-y-auto p-4 sm:p-8">
      {/* Панель действий — не печатается */}
      <div className="doc-print-actions max-w-[210mm] mx-auto mb-4 flex items-center justify-between gap-3">
        <div className="text-white text-sm">
          <p className="font-semibold">{title}</p>
          <p className="text-white/70 text-xs mt-0.5">{sourceName} · печать / сохранение в PDF средствами браузера</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button className="h-11" onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-2" /> Печать / PDF
          </Button>
          <Button variant="outline" className="h-11 bg-white" onClick={onClose}>
            <X className="w-4 h-4 mr-1.5" /> Закрыть
          </Button>
        </div>
      </div>

      <div className="max-w-[210mm] mx-auto bg-white shadow-2xl text-slate-900 print:shadow-none">
        <div className="p-8 sm:p-12 print:p-0 text-[13px] leading-relaxed">
          {docType === 'ks2' && act && <KS2Form act={act} company={company} />}
          {docType === 'ks3' && act && <KS3Form act={act} company={company} />}
          {docType === 'upd' && act && <UPDForm act={act} company={company} />}
          {docType === 'm29' && object && <M29Form object={object} />}
          {docType === 'appendix' && object && <AppendixForm object={object} />}
        </div>
      </div>
    </div>,
    document.body
  )
}

// ---------- Шапка документа ----------

function DocHeader({ company, okud, title, docNumber, docDate }: {
  company: { name: string; okpo: string; okud: string }
  okud?: string
  title: string
  docNumber: string
  docDate: string
}) {
  return (
    <div className="mb-6">
      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
        <span>Форма по ОКУД {okud}</span>
        <span>Дата: {docDate}</span>
      </div>
      <h2 className="text-center font-bold text-[15px] uppercase tracking-wide">{title}</h2>
      <p className="text-center text-[12px] text-slate-600 mt-1">
        Исполнитель: {company.name}, ОКПО {company.okpo}
      </p>
      <p className="text-center text-[12px] text-slate-600">Номер документа: <b>{docNumber}</b></p>
    </div>
  )
}

function ItemsTable({ items, unitHeader = 'Ед. изм.' }: {
  items: { name: string; unit: string; quantity: number; unitPrice: number; total: number }[]
  unitHeader?: string
}) {
  const sum = items.reduce((s, i) => s + i.total, 0)
  return (
    <table className="w-full border-collapse text-[12px] my-4">
      <thead>
        <tr className="bg-slate-100">
          <th className="border border-slate-400 px-2 py-1.5 text-left w-8">№</th>
          <th className="border border-slate-400 px-2 py-1.5 text-left">Наименование работ / позиций</th>
          <th className="border border-slate-400 px-2 py-1.5 text-right w-20">{unitHeader}</th>
          <th className="border border-slate-400 px-2 py-1.5 text-right w-20">Кол-во</th>
          <th className="border border-slate-400 px-2 py-1.5 text-right w-24">Цена, ₽</th>
          <th className="border border-slate-400 px-2 py-1.5 text-right w-28">Стоимость, ₽</th>
        </tr>
      </thead>
      <tbody>
        {items.map((it, i) => (
          <tr key={i}>
            <td className="border border-slate-400 px-2 py-1">{i + 1}</td>
            <td className="border border-slate-400 px-2 py-1">{it.name}</td>
            <td className="border border-slate-400 px-2 py-1 text-right">{it.unit}</td>
            <td className="border border-slate-400 px-2 py-1 text-right">{it.quantity.toLocaleString('ru-RU')}</td>
            <td className="border border-slate-400 px-2 py-1 text-right">{it.unitPrice.toLocaleString('ru-RU')}</td>
            <td className="border border-slate-400 px-2 py-1 text-right font-medium">{it.total.toLocaleString('ru-RU')}</td>
          </tr>
        ))}
        <tr className="bg-slate-50 font-bold">
          <td className="border border-slate-400 px-2 py-1.5" colSpan={5}>Итого</td>
          <td className="border border-slate-400 px-2 py-1.5 text-right">{sum.toLocaleString('ru-RU')}</td>
        </tr>
      </tbody>
    </table>
  )
}

function Signatures({ left, right }: { left: string; right: string }) {
  return (
    <div className="grid grid-cols-2 gap-10 mt-12 text-[12px]">
      <div>
        <p className="font-semibold mb-6">{left}</p>
        <div className="border-t border-slate-500 pt-1 text-slate-600">подпись, ФИО</div>
      </div>
      <div>
        <p className="font-semibold mb-6">{right}</p>
        <div className="border-t border-slate-500 pt-1 text-slate-600">подпись, ФИО, М.П.</div>
      </div>
    </div>
  )
}

// ---------- КС-2 ----------

function KS2Form({ act, company }: { act: DocSourceAct; company: { name: string; okpo: string; okud: string } }) {
  return (
    <div>
      <DocHeader
        company={company}
        title="Акт о приёмке выполненных работ (КС-2)"
        docNumber={act.actNumber}
        docDate={fmtDate(act.actDate)}
      />
      <div className="grid grid-cols-2 gap-4 text-[12px] mb-2">
        <p><b>Строительный объект:</b> {act.objectName}</p>
        <p><b>Заказчик:</b> {act.customerName}</p>
        <p><b>Этап работ:</b> {act.stageName}</p>
        <p><b>Дата составления:</b> {fmtDate(act.actDate)}</p>
      </div>
      <ItemsTable items={act.items} unitHeader="Ед. изм." />
      <p className="text-[12px]">
        Работы выполнены полностью, заказчик претензий по объёму, качеству и срокам не имеет.
      </p>
      <Signatures left="Сдал (исполнитель)" right="Принял (заказчик)" />
    </div>
  )
}

// ---------- КС-3 ----------

function KS3Form({ act, company }: { act: DocSourceAct; company: { name: string; okpo: string; okud: string } }) {
  const rows = [
    { n: 1, name: `Выполнено в отчётном периоде (акт №${act.actNumber})`, amount: act.totalAmount },
    { n: 2, name: 'Итого с начала выполнения работ', amount: act.totalAmount },
  ]
  return (
    <div>
      <DocHeader
        company={company}
        title="Справка о стоимости выполненных работ и затрат (КС-3)"
        docNumber={act.actNumber}
        docDate={fmtDate(act.actDate)}
      />
      <div className="grid grid-cols-2 gap-4 text-[12px] mb-2">
        <p><b>Объект:</b> {act.objectName}</p>
        <p><b>Заказчик:</b> {act.customerName}</p>
        <p><b>Этап:</b> {act.stageName}</p>
        <p><b>Стоимость работ по договору:</b> {act.totalAmount.toLocaleString('ru-RU')} ₽</p>
      </div>
      <table className="w-full border-collapse text-[12px] my-4">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-400 px-2 py-1.5 w-8">№</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Наименование показателя</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-40">Стоимость, ₽</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n}>
              <td className="border border-slate-400 px-2 py-1">{r.n}</td>
              <td className="border border-slate-400 px-2 py-1">{r.name}</td>
              <td className="border border-slate-400 px-2 py-1 text-right font-medium">{r.amount.toLocaleString('ru-RU')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Signatures left="Составил (исполнитель)" right="Проверил (заказчик)" />
    </div>
  )
}

// ---------- УПД ----------

function UPDForm({ act, company }: { act: DocSourceAct; company: { name: string; okpo: string; okud: string } }) {
  const vat = Math.round(act.totalAmount * 20 / 120)
  return (
    <div>
      <DocHeader
        company={company}
        okud="0310032"
        title="Универсальный передаточный документ (УПД)"
        docNumber={act.actNumber}
        docDate={fmtDate(act.actDate)}
      />
      <div className="grid grid-cols-2 gap-4 text-[12px] mb-2">
        <p><b>Продавец (исполнитель):</b> {company.name}</p>
        <p><b>Покупатель (заказчик):</b> {act.customerName}</p>
        <p><b>Объект:</b> {act.objectName}</p>
        <p><b>Основание:</b> этап «{act.stageName}»</p>
      </div>
      <ItemsTable items={act.items} />
      <div className="text-[12px] space-y-0.5">
        <p>Всего к оплате: <b>{act.totalAmount.toLocaleString('ru-RU')} ₽</b></p>
        <p>В том числе НДС (20%): {vat.toLocaleString('ru-RU')} ₽</p>
        <p>Передача результатов выполненных работ оформлена настоящим документом.</p>
      </div>
      <Signatures left="Исполнитель" right="Заказчик" />
    </div>
  )
}

// ---------- М-29 ----------

function M29Form({ object }: { object: DocSourceObject }) {
  return (
    <div>
      <DocHeader
        company={{ name: 'ООО «ЭлектроМонтажСервис»', okpo: '', okud: '' }}
        title="Журнал учёта выполнения работ и расхода материалов (М-29)"
        docNumber={object.contractNumber ?? '—'}
        docDate={fmtDate(new Date().toISOString())}
      />
      <div className="grid grid-cols-2 gap-4 text-[12px] mb-2">
        <p><b>Объект:</b> {object.name}</p>
        <p><b>Адрес:</b> {object.address}</p>
      </div>
      <p className="text-[12px] font-semibold mt-4 mb-1">Расход материалов по норме (ведомость) и поставка:</p>
      <table className="w-full border-collapse text-[12px] my-2">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-400 px-2 py-1.5 w-8">№</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Материал</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-20">Ед.</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">По договору</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">Поставлено</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">Отклонение</th>
          </tr>
        </thead>
        <tbody>
          {object.estimate.filter((e) => e.type === 'material').map((e, i) => {
            const delivered = object.materialsDelivered
              .filter((d) => d.name.toLowerCase().trim() === e.name.toLowerCase().trim())
              .reduce((s, d) => s + d.quantity, 0)
            const diff = delivered - e.quantityPlanned
            return (
              <tr key={i}>
                <td className="border border-slate-400 px-2 py-1">{i + 1}</td>
                <td className="border border-slate-400 px-2 py-1">{e.name}</td>
                <td className="border border-slate-400 px-2 py-1 text-right">{e.unit}</td>
                <td className="border border-slate-400 px-2 py-1 text-right">{e.quantityPlanned.toLocaleString('ru-RU')}</td>
                <td className="border border-slate-400 px-2 py-1 text-right">{delivered.toLocaleString('ru-RU')}</td>
                <td className={`border border-slate-400 px-2 py-1 text-right ${diff > 0 ? 'text-red-700 font-bold' : ''}`}>
                  {diff > 0 ? `+${diff.toLocaleString('ru-RU')}` : diff.toLocaleString('ru-RU')}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <Signatures left="Прораб" right="Снабженец" />
    </div>
  )
}

// ---------- Приложение №1 (ведомость объёмов работ) ----------

function AppendixForm({ object }: { object: DocSourceObject }) {
  return (
    <div>
      <DocHeader
        company={{ name: 'ООО «ЭлектроМонтажСервис»', okpo: '', okud: '' }}
        title="Приложение №1 к договору. Ведомость объёмов работ"
        docNumber={object.contractNumber ?? '—'}
        docDate={fmtDate(new Date().toISOString())}
      />
      <div className="grid grid-cols-2 gap-4 text-[12px] mb-2">
        <p><b>Объект:</b> {object.name}, {object.address}</p>
        <p><b>Заказчик:</b> {object.customerName}</p>
      </div>
      <ItemsTable
        items={object.estimate.map((e) => ({
          name: `${e.type === 'material' ? '[М] ' : '[Р] '}${e.name}`,
          unit: e.unit,
          quantity: e.quantityPlanned,
          unitPrice: e.unitPrice,
          total: e.totalPlanned,
        }))}
      />
      <Signatures left="Исполнитель" right="Заказчик" />
    </div>
  )
}
