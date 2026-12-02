# Монтаж — PWA для электромонтажников

Сечение кабеля, автомат и УЗО, «прибор → решение», конструктор щита, справочник ПУЭ.
Работает без аккаунта и без сети после первого открытия.

## Структура

```
apps/web              клиент: React 18 + Vite 5 + Tailwind, PWA (injectManifest, src/sw.ts), Dexie
apps/api              сервер: вход, оплата Т-Банк СБП / ЮKassa, синхронизация (docs/DEPLOY.md)
packages/calc-core    расчётное ядро — перенесено из reference/calc 1:1, тесты в test/
packages/norms-data   нормативные таблицы — перенесены из reference/norms 1:1
packages/shared       общие типы (команды синхронизации)
```

## Команды

```bash
pnpm install
pnpm dev                 # http://localhost:5173
pnpm -r typecheck
pnpm -r test             # 99 тестов calc-core
pnpm -r build            # apps/web/dist — готовая статика с service worker
pnpm --filter @montazh/web preview
```

Деплой статики: `netlify.toml` (Netlify) или `deploy/nginx.conf` (VPS).
Переменные окружения — `.env.example`.

## Исходные материалы

`prompt-qwen-code-montazh.json` (v1.5), `АРХИТЕКТУРА-PWA-Монтаж.md`, `ЛЕНДИНГ-И-ОФОРМЛЕНИЕ.md`,
`СВЕРКА-С-ТЗ-КОНКУРЕНТОВ.md`, `reference/` (эталонный код), `sources/` (ТЗ по конкурентам).
Что сделано и что осталось — `docs/PLAN.md` и `docs/REPORT.md`.
