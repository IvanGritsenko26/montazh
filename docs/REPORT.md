# Отчёт о сборке

## Шаг 1–2. Расчётное ядро

Перенесено из `reference/` без изменения формул, таблиц и коэффициентов.

**packages/norms-data/src** ← `reference/norms/*.ts`: pue134, protection, resistance, voltageDrop,
lighting, board, templates, tariffs, handbook, index.
Добавлено: `cableBrands.ts` (марка и жильность для «готового решения», ГОСТ 31996-2012),
`version.ts` (редакции норм, дата сверки 31.10.2026). В `index.ts` добавлены реэкспорты board,
cableBrands, version.

**packages/calc-core/src** ← `reference/calc/*.ts`: cable, breaker, voltageDrop, selectivity,
phaseZero, diameter, lighting, panel, board, common, format. `reference/calc/handbook.ts`
не копировался: это тот же файл, что `reference/norms/handbook.ts` (отличается только импорт).
Добавлено: `load.ts` («Нагрузка линии», тонкий слой над calcLoadCurrent/calcCable), `index.ts`.

Что поменяно и почему:
- пути импорта: `@/data/norms` → `@montazh/norms-data`, `@/lib/calc/*` → `./*`, в тестах → `../src/*`;
- `normAnchors.test.ts`: в монорепо исходники лежат в нескольких пакетах, поэтому тест сканирует
  `packages/calc-core/src`, `packages/norms-data/src` и `apps/web/src` вместо одной папки `src`.
  Проверки и ожидания не менялись;
- `index.ts`: имена `fmt`, `ConductorMaterial`, `CurveLetter` есть в нескольких модулях эталона,
  поэтому они реэкспортированы явно (варианты из phaseZero/format — под псевдонимами).

Тест якорей нашёл 2 мёртвые ссылки в эталонном UI (`reference/components/calcs.tsx`):
`gost-50571-5-52-app-g` → исправлено на `gost-50571-g`, `pue-7-1` → `pue-7-1-79`.

### Результат `pnpm -r test`

```
 ✓ test/cable.test.ts (18 tests)
 ✓ test/breaker.test.ts (15 tests)
 ✓ test/board.test.ts (13 tests)
 ✓ test/selectivity.test.ts (13 tests)
 ✓ test/voltageDrop.test.ts (12 tests)
 ✓ test/diameter.test.ts (9 tests)
 ✓ test/phaseZero.test.ts (9 tests)
 ✓ test/normAnchors.test.ts (4 tests)
 ✓ test/load.test.ts (6 tests)
 Test Files  9 passed (9)
      Tests  99 passed (99)
```

В эталоне 93 теста (в промте указано «около 97» — это была оценка; `it(` в reference/calc — 93).
Контрольная точка: 5 кВт, 220 В, cosφ 0,95, медь, один трёхжильный в трубе, 25 °C →
I_B 23,92 А, сечение 4 мм², I_Z 27 А, автомат 25 А — проходит в тесте и в интерфейсе.

## Шаги 3–5, 8. Клиент и PWA

- Экраны калькуляторов, конструктора щита и UI-кит взяты из `reference/components`
  (calcs.tsx, BoardTab.tsx, kit.tsx), поменяны только импорты. Поля ввода — `type="text"
  inputMode="decimal"` высотой 48 px, принимают запятую и точку.
- Новые экраны: «Прибор → решение» (поверх planBoard, одна линия), «Нагрузка линии».
- Справочник: поиск `searchNorms` («узо» → 8 карточек, «7.1.79» → п. 7.1.79), фильтр по документам.
- Проекты в IndexedDB (Dexie), лимит 3, резервная копия JSON и восстановление.
- PWA: `vite-plugin-pwa` injectManifest, `src/sw.ts` — прекэш сборки, навигация NetworkFirst 3 с →
  index.html → offline.html, обновление по кнопке «Обновить».
- Начальный JS: 156 КБ gzip (лимит 200 КБ), щит и экран калькулятора — отдельными чанками.

Проверено в Chromium 375×812: главный экран, контрольная точка кабеля, справочник, щит;
после первого визита в режиме офлайн открываются /calc/phase-zero и /board; в ландшафте 812×375
нет горизонтальной прокрутки; ошибок в консоли нет.

## Что не сделано (следующие шаги)

- shadcn/ui не подключён: 4 простых компонента (button, badge, input, label) написаны вручную
  в том же API — этого хватает эталонным экранам.
- История расчётов, «Сохранить в проект», «Поделиться», избранное.
- Паспорт щита с QR, ссылка заказчику `/p#…` (lz-string), PDF через pdfmake.
- Смета, расценки, чек-листы (шаг 7a); лендинги, онбординг, пейволл (8a); Telegram/MAX (8b).
- Разделы справочника «Щиты/Электрика/Безопасность» из montazh2-single-file.html.
- Ток КЗ от трансформатора: нужна таблица Z_т с источником (TODO из промта).
- Playwright e2e пока прогоняется скриптом вне репозитория; оформить в `apps/web/tests/e2e`.
- В `norms-data/tariffs.ts` цены старые (Pro 500 ₽/мес), в decisions_final — 349/2490/4990.
  В интерфейсе тарифы пока не показываются.
