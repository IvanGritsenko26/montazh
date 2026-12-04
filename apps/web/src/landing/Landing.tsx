/**
 * Посадки «/», «/shchit», «/brigada». Блок = страх → факт → одна кнопка
 * (ЛЕНДИНГ-И-ОФОРМЛЕНИЕ.md, раздел 4). Рендерится и на сервере (пре-рендер), поэтому
 * без обращений к window во время рендера.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, FileText, Plane, QrCode, Smartphone } from 'lucide-react';
import { calcCable, INSTALLATION_OPTIONS, type InstallationColumn } from '@montazh/calc-core/cable';
import { planBoard } from '@montazh/calc-core/board';
import { NORM_CARDS, NORM_DOCS, HANDBOOK_CHECKED_AT } from '@montazh/norms-data/handbook';
import { cableBrandLabel } from '@montazh/norms-data/cableBrands';
import { PLAN_FEATURES, PRO_PRICES } from '@montazh/shared';
import { cn, lines as linesWord } from '@/lib/utils';
import { track } from '@/lib/track';
import { SELLER } from '@/lib/seller';
import { FAQ, HIGH_CONCEPT, SEGMENTS, TAGLINE, type Segment } from './content';

const fmt = (n: number, d = 1) => n.toFixed(d).replace(/\.?0+$/, '').replace('.', ',');
const rub = (n: number) => n.toLocaleString('ru-RU') + ' ₽';

function Section({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return <section id={id} className={cn('mx-auto w-full max-w-5xl px-4 py-10 sm:py-16', className)}>{children}</section>;
}
function H2({ children }: { children: ReactNode }) {
  return <h2 className="max-w-[680px] font-display text-[28px] font-semibold leading-tight sm:text-[34px]">{children}</h2>;
}
function Lead({ children }: { children: ReactNode }) {
  return <p className="mt-3 max-w-[680px] text-[17px] leading-relaxed text-muted-foreground">{children}</p>;
}
function Cta({ to, children, onClick, secondary }: { to: string; children: ReactNode; onClick?: () => void; secondary?: boolean }) {
  return (
    <Link to={to} onClick={onClick} className={cn('inline-flex h-[52px] items-center justify-center gap-2 rounded-[10px] px-6 text-[18px] font-semibold transition',
      secondary ? 'border border-border hover:bg-muted' : 'bg-primary text-primary-foreground hover:brightness-95')}>
      {children}{!secondary ? <ArrowRight className="h-5 w-5" /> : null}
    </Link>
  );
}
function Tape() {
  return <div aria-hidden className="h-2 w-full opacity-80" style={{ backgroundImage: 'repeating-linear-gradient(45deg, hsl(var(--primary)) 0 12px, transparent 12px 24px)' }} />;
}

function Header() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4">
      <Link to="/" className="flex min-w-0 items-center gap-2">
        <svg viewBox="0 0 512 512" className="h-9 w-9 shrink-0" aria-hidden><rect width="512" height="512" rx="96" fill="#0B0D0E" /><path d="M290 64 150 288h92l-30 160 150-232h-96z" fill="#FFB02E" /></svg>
        <span className="min-w-0 leading-none">
          <span className="block font-display text-xl font-semibold uppercase tracking-wide">Монтаж</span>
          <span className="mt-0.5 block text-[12px] text-muted-foreground">{TAGLINE}</span>
        </span>
      </Link>
      <nav className="flex items-center gap-1 text-[15px]">
        <a href="#prices" className="hidden h-11 items-center px-3 text-muted-foreground hover:text-foreground sm:flex">Тарифы</a>
        <Link to="/home" className="flex h-11 shrink-0 items-center rounded-[10px] border border-border px-3 font-medium hover:bg-muted sm:px-4"><span className="sm:hidden">Открыть</span><span className="hidden sm:inline">Открыть приложение</span></Link>
      </nav>
    </header>
  );
}

function Hero({ segment }: { segment: Segment }) {
  const c = SEGMENTS[segment];
  return (
    <Section className="pb-6 pt-6 sm:pt-14">
      <p className="text-[15px] font-medium text-primary">{HIGH_CONCEPT}</p>
      <h1 className="mt-3 max-w-[760px] font-display text-[32px] font-semibold leading-[1.1] sm:text-[52px]">{c.offer}</h1>
      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[16px]">
        {['По ПУЭ 7 и ГОСТ', 'Без интернета', 'Бесплатно, без регистрации'].map((f) => (
          <li key={f} className="flex items-center gap-2"><Check className="h-5 w-5 text-primary" strokeWidth={2.5} />{f}</li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Cta to={c.cta.to} onClick={() => track('landing_cta', segment)}>{c.cta.label}</Cta>
        <a href="#install" className="text-[15px] text-muted-foreground underline underline-offset-4">Как поставить на телефон</a>
      </div>
      <p className="mt-6 text-sm text-muted-foreground">11 калькуляторов · {NORM_CARDS.length} пунктов норм · 93 контрольных расчёта</p>
    </Section>
  );
}

/** Блок 2: живой калькулятор на настоящем calc-core. */
function LiveCalc() {
  const [kw, setKw] = useState('5');
  const [phases, setPhases] = useState<1 | 3>(1);
  const [mat, setMat] = useState<'cu' | 'al'>('cu');
  const [inst, setInst] = useState('wire-one-three-tube');
  const [touched, setTouched] = useState(false);
  const o = INSTALLATION_OPTIONS.find((x) => x.id === inst)!;
  const r = useMemo(() => calcCable({
    mode: 'power', powerKw: Math.max(0, Number(kw.replace(',', '.')) || 0), phases, cosPhi: 0.95, material: mat,
    kind: o.kind, column: o.column as InstallationColumn, ambientC: 25, bundleCount: 1, breakerA: 'auto',
  }), [kw, phases, mat, o]);
  useEffect(() => { if (touched) track('landing_calc_used'); }, [touched]);
  const seg = (active: boolean) => cn('h-12 flex-1 rounded-md text-[15px]', active ? 'bg-card font-semibold shadow-sm' : 'text-muted-foreground');
  return (
    <Section id="calc">
      <H2>Проверьте на своей задаче</H2>
      <Lead>Введите мощность — сечение, автомат и марка кабеля появятся сразу. Без контактов и регистрации.</Lead>
      <div className="mt-6 grid gap-6 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 sm:p-6">
        <div className="space-y-4" onInput={() => setTouched(true)} onClick={() => setTouched(true)}>
          <label className="block">
            <span className="mb-1.5 block text-sm text-muted-foreground">Мощность нагрузки, кВт</span>
            <input value={kw} onChange={(e) => setKw(e.target.value)} inputMode="decimal" className="h-[52px] w-full rounded-[10px] border border-border bg-background px-4 text-[20px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-primary/50" />
          </label>
          <div className="flex gap-1 rounded-[10px] bg-muted p-1">
            <button type="button" className={seg(phases === 1)} onClick={() => setPhases(1)}>1 фаза</button>
            <button type="button" className={seg(phases === 3)} onClick={() => setPhases(3)}>3 фазы</button>
          </div>
          <div className="flex gap-1 rounded-[10px] bg-muted p-1">
            <button type="button" className={seg(mat === 'cu')} onClick={() => setMat('cu')}>Медь</button>
            <button type="button" className={seg(mat === 'al')} onClick={() => setMat('al')}>Алюминий</button>
          </div>
          <select value={inst} onChange={(e) => setInst(e.target.value)} aria-label="Способ прокладки" className="h-[52px] w-full rounded-[10px] border border-border bg-background px-3 text-[15px]">
            {INSTALLATION_OPTIONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col justify-between rounded-xl bg-background p-4">
          <div>
            <p className="text-sm text-muted-foreground">Ток нагрузки {fmt(r.ib, 2)} А</p>
            {r.sectionMm2 ? (
              <>
                <p className="mt-2 font-display text-[40px] font-semibold leading-none">{fmt(r.sectionMm2)} мм²</p>
                <p className="mt-3 text-[17px] font-medium">{cableBrandLabel(mat, phases, r.sectionMm2)}{r.breakerA ? ` · автомат ${r.breakerA} А` : ''}</p>
                <p className="mt-1 text-sm text-muted-foreground">Допустимый ток {r.izCorrected ? fmt(r.izCorrected) : '—'} А · {r.tableRef.label}</p>
              </>
            ) : (
              <p className="mt-2 text-[17px]">Нагрузка больше таблицы — разделите на несколько линий.</p>
            )}
          </div>
          <Link to="/calc/cable" className="mt-4 inline-flex h-12 items-center gap-2 font-semibold text-foreground underline-offset-4 hover:underline">Полный расчёт с поправками <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    </Section>
  );
}

function Norms() {
  return (
    <Section>
      <H2>Каждое число — из документа, а не с форума</H2>
      <Lead>Под каждым результатом — пункт нормы и пошаговое решение. Сверено {HANDBOOK_CHECKED_AT}.</Lead>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <ul className="flex flex-wrap content-start gap-2">
          {NORM_DOCS.map((d) => <li key={d.id} className="rounded-full border border-border px-3 py-1.5 text-sm">{d.short}</li>)}
        </ul>
        <ol className="space-y-2 rounded-xl border border-border bg-card p-4 font-mono text-[13px]">
          <li><span className="text-muted-foreground">1.</span> I = 5000 / (220 · 0,95) = 23,92 А</li>
          <li><span className="text-muted-foreground">2.</span> 2,5 мм² держит 21 А &lt; 23,92 А — мало</li>
          <li><span className="text-muted-foreground">3.</span> 4 мм² держит 27 А ≥ 23,92 А — подходит</li>
          <li><span className="text-muted-foreground">4.</span> 23,92 ≤ 25 ≤ 27 А — автомат 25 А</li>
          <li className="pt-1 font-sans text-muted-foreground">ПУЭ табл. 1.3.4 · ГОСТ Р 50571.4.43, п. 433.1</li>
        </ol>
      </div>
      <Link to="/handbook" className="mt-5 inline-flex h-12 items-center gap-2 font-semibold underline-offset-4 hover:underline">Открыть справочник <ArrowRight className="h-4 w-4" /></Link>
    </Section>
  );
}

function Steps() {
  const steps = [['Открыл', 'С главного экрана телефона, без браузера и входа'], ['Ввёл мощность', 'Остальное подставлено: cos φ, температура, прокладка'], ['Показал заказчику', 'Решение с пунктом ПУЭ, PDF или ссылка']];
  return (
    <Section>
      <H2>Первый расчёт — за 10 секунд</H2>
      <ol className="mt-6 grid gap-4 sm:grid-cols-3">
        {steps.map(([t, d], i) => (
          <li key={t} className="rounded-xl border border-border bg-card p-5">
            <span className="font-display text-[32px] font-semibold text-primary">{i + 1}</span>
            <p className="mt-1 text-[18px] font-semibold">{t}</p>
            <p className="mt-1 text-muted-foreground">{d}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const DEMO_GROUPS = ['light', 'sockets', 'hob', 'washing'] as const;
function BoardDemo() {
  const res = useMemo(() => planBoard({
    groups: DEMO_GROUPS.map((id, i) => {
      const base = { sockets: 2.5, light: 0.6, hob: 7.4, washing: 2.5 }[id];
      return { id: `d${i}`, presetId: id, count: id === 'sockets' ? 3 : 1, powerKw: base, lengthM: 15, phases: 1 as const, cosPhi: 0.95, wet: false, motor: false, rcdMode: 'auto' as const, rcbo: false };
    }),
    inputPhases: 1, supplyKw: 15, fireRcd: true, priceTier: 'budget',
  }), []);
  return (
    <Section>
      <H2>Щит в квартиру за минуту</H2>
      <Lead>Отметили группы — получили автоматы, УЗО, кабель, раскладку на DIN-рейке и закупку в рублях.</Lead>
      <div className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
        <ul className="divide-y divide-border">
          {res.lines.map((l, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
              <span className="font-medium">{l.title}</span>
              <span className="text-[15px] text-muted-foreground">{l.cableBrand} · {l.curve}{l.breakerA}{l.rcdMa ? ` · УЗО ${l.rcdMa} мА` : ''}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t border-border bg-muted/50 px-4 py-3 font-semibold">
          <span>Закупка, {linesWord(res.lines.length)}</span><span className="tabular-nums">{rub(res.priceMin)} — {rub(res.priceMax)}</span>
        </p>
      </div>
      <div className="mt-6"><Cta to="/start" onClick={() => track('landing_cta', 'board')}>Собрать свой щит</Cta></div>
    </Section>
  );
}

function Passport() {
  return (
    <Section>
      <div className="grid items-center gap-8 sm:grid-cols-2">
        <div>
          <H2>Отдайте заказчику паспорт щита</H2>
          <Lead>Таблица линий, автоматы, УЗО, кабели и QR на дверце щита. Заказчик открывает по ссылке без приложения — так выглядит мастер, которого зовут снова.</Lead>
        </div>
        <div className="rounded-xl border border-border bg-white p-5 text-slate-900 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs text-slate-500">Сергей Петров · Самозанятый · +7 900 …</p><p className="mt-1 text-lg font-bold">Паспорт электрощита</p><p className="text-sm">кв. 12, ул. Ленина, 5</p></div>
            <QrCode className="h-16 w-16" strokeWidth={1.25} />
          </div>
          <table className="mt-3 w-full text-left text-[12px]"><tbody>
            {[['1', 'Освещение', 'B10'], ['2', 'Розетки кухни', 'C16 · УЗО 30 мА'], ['3', 'Варочная панель', 'C32 · УЗО 30 мА']].map((r) => (
              <tr key={r[0]} className="border-t border-slate-200"><td className="py-1 pr-2">{r[0]}</td><td className="py-1 pr-2">{r[1]}</td><td className="py-1">{r[2]}</td></tr>
            ))}
          </tbody></table>
        </div>
      </div>
    </Section>
  );
}

function Offline() {
  return (
    <Section>
      <div className="flex items-start gap-4 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <Plane className="mt-1 h-8 w-8 shrink-0 text-primary" strokeWidth={1.75} />
        <div>
          <H2>В подвале и на чердаке тоже работает</H2>
          <Lead>После первого открытия все расчёты, справочник, щит, сметы и паспорт работают в режиме самолёта. Данные хранятся в телефоне.</Lead>
        </div>
      </div>
    </Section>
  );
}

function Pricing() {
  const year = PRO_PRICES.find((p) => p.period === 'year')!;
  const cols = [
    { name: 'Бесплатно', price: '0 ₽', sub: 'навсегда', items: PLAN_FEATURES.free, cta: { to: '/start', label: 'Начать бесплатно' }, main: true },
    { name: 'PRO', price: year.label, sub: `${year.hint} · или 349 ₽ в месяц · 4 990 ₽ навсегда`, items: PLAN_FEATURES.pro, note: '7 дней бесплатно, без карты' },
    { name: 'Бригада', price: '9 900 ₽ в год', sub: 'до 5 человек · 14 900 ₽ до 15', items: PLAN_FEATURES.brigada, note: '14 дней бесплатно, без карты' },
  ];
  return (
    <Section id="prices">
      <H2>Тарифы</H2>
      <Lead>Бесплатное никогда не станет платным. Все калькуляторы — бесплатно и без рекламы.</Lead>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {cols.map((c) => (
          <div key={c.name} className={cn('flex flex-col rounded-2xl border bg-card p-5', c.main ? 'border-primary' : 'border-border')}>
            <p className="font-semibold">{c.name}</p>
            <p className="mt-2 font-display text-[28px] font-semibold leading-none">{c.price}</p>
            <p className="mt-1 text-sm text-muted-foreground">{c.sub}</p>
            <ul className="mt-4 flex-1 space-y-2 text-[15px]">
              {c.items.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.5} />{i}</li>)}
            </ul>
            {c.cta ? <div className="mt-5"><Cta to={c.cta.to}>{c.cta.label}</Cta></div> : <p className="mt-5 text-sm text-muted-foreground">{c.note}</p>}
          </div>
        ))}
      </div>
    </Section>
  );
}

function Brigada({ primary }: { primary?: boolean }) {
  const items = [['Объекты и задачи', 'Кто где работает сегодня, статус по каждому этапу'], ['Замеры с фото и GPS', 'Монтажник вносит метры с объекта, даже без сети'], ['Материалы и оплаты', 'Светофор оплат по этапам, ничего не «съели»'], ['КС-2, КС-3, М-29', 'Акты из ведомости одной кнопкой']];
  return (
    <Section>
      <H2>Бригаде: объекты, замеры и оплаты в одном телефоне</H2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {items.map(([t, d]) => (
          <div key={t} className="rounded-xl border border-border bg-card p-5"><p className="text-[18px] font-semibold">{t}</p><p className="mt-1 text-muted-foreground">{d}</p></div>
        ))}
      </div>
      <div className="mt-6"><Cta to="/demo" secondary={!primary} onClick={() => track('landing_cta', 'demo')}>Открыть демо-объект</Cta></div>
    </Section>
  );
}

function Faq() {
  return (
    <Section>
      <H2>Вопросы</H2>
      <div className="mt-6 divide-y divide-border rounded-xl border border-border bg-card">
        {FAQ.map((f) => (
          <details key={f.q} className="group px-4">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 text-[17px] font-medium">
              {f.q}<ChevronDown className="h-5 w-5 shrink-0 transition group-open:rotate-180" />
            </summary>
            <p className="pb-4 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

function Install() {
  const [ios, setIos] = useState(false);
  const [evt, setEvt] = useState<(Event & { prompt: () => Promise<void> }) | null>(null);
  useEffect(() => {
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const h = (e: Event) => { e.preventDefault(); setEvt(e as Event & { prompt: () => Promise<void> }); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  return (
    <Section id="install">
      <div className="rounded-2xl bg-[#0B0D0E] p-6 text-[#F5F1EA] sm:p-10">
        <p className="text-[15px] font-medium text-primary">{HIGH_CONCEPT}</p>
        <h2 className="mt-2 font-display text-[28px] font-semibold leading-tight sm:text-[34px]">Поставьте на телефон в 1 тап</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="flex gap-3"><Smartphone className="h-6 w-6 shrink-0 text-primary" /><p><b>Android:</b> кнопка «Установить» ниже или меню браузера → «Добавить на главный экран»</p></div>
          <div className="flex gap-3"><Smartphone className="h-6 w-6 shrink-0 text-primary" /><p><b>iPhone:</b> Safari → «Поделиться» → «На экран „Домой“»</p></div>
          <div className="flex gap-3"><FileText className="h-6 w-6 shrink-0 text-primary" /><p><b>Компьютер:</b> откройте этот адрес на телефоне — всё сохранится там</p></div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          {evt && !ios ? (
            <button type="button" onClick={async () => { await evt.prompt(); track('pwa_installed'); }} className="inline-flex h-[52px] items-center rounded-[10px] bg-primary px-6 text-[18px] font-semibold text-primary-foreground">Поставить на телефон</button>
          ) : (
            <Link to="/start" className="inline-flex h-[52px] items-center gap-2 rounded-[10px] bg-primary px-6 text-[18px] font-semibold text-primary-foreground">Начать бесплатно <ArrowRight className="h-5 w-5" /></Link>
          )}
        </div>
      </div>
    </Section>
  );
}

function Footer() {
  const tg = import.meta.env.VITE_SUPPORT_TG as string | undefined;
  return (
    <footer className="mx-auto w-full max-w-5xl px-4 pb-10 pt-4 text-sm text-muted-foreground">
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Link to="/handbook" className="hover:text-foreground">Справочник норм</Link>
        <Link to="/oferta" className="hover:text-foreground">Оферта</Link>
        <Link to="/privacy" className="hover:text-foreground">Конфиденциальность</Link>
        {tg ? <a href={`https://t.me/${tg.replace(/^@/, '')}`} className="hover:text-foreground">Поддержка в Telegram</a> : null}
      </div>
      <p className="mt-3">Расчёты предварительные, для типовых условий. Итоговые решения — по проекту и месту монтажа.</p>
      <p className="mt-3">{SELLER.name} · ИНН {SELLER.inn} · ОГРНИП {SELLER.ogrnip} · <a href={`mailto:${SELLER.email}`} className="hover:text-foreground">{SELLER.email}</a>{SELLER.phone ? ` · ${SELLER.phone}` : ''}</p>
    </footer>
  );
}

export function Landing({ segment }: { segment: Segment }) {
  const blocks: Record<string, ReactNode> = {
    calc: <LiveCalc key="calc" />, norms: <Norms key="norms" />, steps: <Steps key="steps" />, board: <BoardDemo key="board" />,
    passport: <Passport key="passport" />, offline: <Offline key="offline" />, prices: <Pricing key="prices" />,
    brigada: <Brigada key="brigada" primary={segment === 'brigada'} />, faq: <Faq key="faq" />, install: <Install key="install" />,
  };
  const order = segment === 'shchit'
    ? ['board', 'calc', 'norms', 'passport', 'steps', 'offline', 'prices', 'brigada', 'faq', 'install']
    : segment === 'brigada'
      ? ['brigada', 'board', 'passport', 'calc', 'offline', 'prices', 'faq', 'install']
      : ['calc', 'norms', 'steps', 'board', 'passport', 'offline', 'prices', 'brigada', 'faq', 'install'];
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Header />
      <main>
        <Hero segment={segment} />
        <Tape />
        {order.map((k, i) => (i === 5 ? [<Tape key="tape2" />, blocks[k]] : blocks[k]))}
      </main>
      <Footer />
    </div>
  );
}
