# Выкладка «Монтажа» на домен

Всё работает на одном VPS (1 ядро, 1–2 ГБ памяти хватает): база PostgreSQL, сервер API и сайт с HTTPS.

## 1. Что нужно заранее

- VPS с Ubuntu 22.04+ (Timeweb Cloud, Selectel, Beget и т. п.) и установленным Docker.
- Домен. В DNS у регистратора — запись `A` на IP сервера (и `www`, если нужен).
- Для приёма оплаты: терминал Т-Банк интернет-эквайринга (СБП включается в кабинете), при желании — магазин ЮKassa для карт.

## 2. Запуск

```bash
git clone https://github.com/IvanGritsenko26/montazh.git && cd montazh
cp .env.example .env
nano .env          # DOMAIN, POSTGRES_PASSWORD, JWT_SECRET (openssl rand -hex 32), реквизиты VITE_SELLER_*
docker compose up -d --build
```

Через минуту сайт открывается по `https://ваш-домен` — сертификат Caddy выпускает сам.
Обновление: `git pull && docker compose up -d --build`.

## 3. Оплата

1. В кабинете Т-Банка возьмите `TerminalKey` и пароль терминала → `TBANK_TERMINAL_KEY`, `TBANK_PASSWORD`.
2. `TBANK_TAXATION` и `TBANK_FFD_VERSION` — как настроено в кабинете (без них чек 54-ФЗ не сформируется и оплата не начнётся).
3. Адрес уведомлений передаётся в каждом платеже автоматически: `https://ваш-домен/api/billing/tbank/notify`.
4. ЮKassa (необязательно): `YOOKASSA_SHOP_ID`, `YOOKASSA_SECRET_KEY`; в кабинете ЮKassa укажите HTTP-уведомления на `https://ваш-домен/api/billing/yookassa/notify` (событие `payment.succeeded`).
5. После правки `.env`: `docker compose up -d`.

Пока ключей нет, экран оплаты пишет «Оплата временно недоступна». Для проверки на тестовом сервере можно включить `DEMO_PAYMENTS=1` — оплата подтверждается кнопкой без списания денег. В бою держите `DEMO_PAYMENTS=0`.

Проверка терминала: сделайте оплату на 349 ₽ (PRO на месяц) своей картой или по СБП — после возврата на сайт должен включиться PRO, а в «Ещё → Тариф» появиться дата окончания.

## 4. Резервные копии базы

```bash
docker compose exec db pg_dump -U montazh montazh | gzip > backup-$(date +%F).sql.gz
```

Поставьте это в cron раз в сутки. Данные пользователей в любом случае лежат и на их устройствах.

## 5. Без своего сервера

Только сайт и калькуляторы (без оплаты и синхронизации) можно выложить на Netlify — `netlify.toml` уже в репозитории. Экран оплаты в таком варианте сообщит, что оплата недоступна.
