/** Лист паспорта щита (A4). Общий для экрана паспорта и публичной страницы /p. */
import type { PassportData } from '@/features/share/passport';
import { Qr } from './Qr';

const cell: React.CSSProperties = { border: '1px solid #cbd5e1', padding: '5px 7px', verticalAlign: 'top' };

export function PassportSheet({ data, qrUrl, logo }: { data: PassportData; qrUrl?: string; logo?: string }) {
  const by = [data.by.name, data.by.status, data.by.inn ? `ИНН ${data.by.inn}` : '', data.by.phone].filter(Boolean).join(' · ');
  return (
    <div className="passport-sheet mx-auto w-full max-w-3xl bg-white p-6 text-[12.5px] leading-relaxed text-slate-900 shadow-xl sm:p-8 print:max-w-none print:p-0 print:shadow-none">
      <header style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          {logo ? <img src={logo} alt="" style={{ maxHeight: 40, marginBottom: 6 }} /> : null}
          {by ? <p style={{ margin: 0, color: '#475569' }}>{by}</p> : null}
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: '8px 0 2px' }}>Паспорт электрощита</h1>
          <p style={{ margin: 0 }}>{data.title}</p>
        </div>
        {qrUrl ? <Qr value={qrUrl} size={112} /> : null}
      </header>
      <table style={{ width: '100%', borderCollapse: 'collapse', margin: '14px 0', fontSize: 12 }}>
        <tbody>
          {[
            ['Объект', data.address || '—'],
            ['Заказчик', data.customer || '—'],
            ['Ввод', data.input],
            ['Дата монтажа', data.date],
          ].map(([k, v]) => (
            <tr key={k}><td style={{ ...cell, width: 140, background: '#f8fafc' }}>{k}</td><td style={cell}>{v}</td></tr>
          ))}
        </tbody>
      </table>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5, minWidth: 520 }}>
          <thead>
            <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
              {['№', 'Назначение', 'Фаза', 'Автомат', 'УЗО / АВДТ', 'Кабель', 'Длина, м'].map((h) => <th key={h} style={cell}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l) => (
              <tr key={l.n}>
                <td style={cell}>{l.n}</td><td style={cell}>{l.t}</td><td style={cell}>{l.ph}</td>
                <td style={cell}>{l.b}</td><td style={cell}>{l.r}</td><td style={cell}>{l.c}</td><td style={cell}>{l.l}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.note ? <p style={{ marginTop: 12 }}>{data.note}</p> : null}
      <p style={{ marginTop: 16, color: '#475569', fontSize: 11 }}>
        Номера линий соответствуют маркировке аппаратов в щите. Перед работами на линии отключите её автомат и убедитесь в отсутствии напряжения.
      </p>
      <div style={{ display: 'flex', gap: 32, marginTop: 28, fontSize: 11.5 }}>
        <span>Исполнитель ____________________</span>
        <span>Заказчик ____________________</span>
      </div>
    </div>
  );
}
