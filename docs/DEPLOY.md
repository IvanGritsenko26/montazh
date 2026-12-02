# Выкладка «Монтажа» на домен

Всё работает на одном VPS (1 ядро, 1–2 ГБ памяти хватает): база PostgreSQL, сервер API и сайт с HTTPS.

## 1. Что нужно заранее

- VPS с Ubuntu 22.04+ (Timeweb Cloud, Selectel, Beget и т. п.) и установленным Docker.
- Домен. В DNS у регистратора — запись `A` на IP сервера (и `www`, если нужен).
- Для приёма оплаты: терминал Т-Банк интернет-эквайринга (СБП включается в кабинете), при желании — магазин ЮKassa для карт.

## 2. Запуск одной командой

```bash
git clone https://github.com/IvanGritsenko26/montazh.git /opt/montazh && bash /opt/montazh/deploy/install.sh ваш-домен
```

Скрипт ставит Docker, добавляет файл подкачки, создаёт `.env` со случайными паролями и запускает всё. Русский домен пишется в punycode: `сп52.рф` → `xn--52-hmch.xn--p1ai`.

## 2а. Запуск вручную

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

## 4. Telegram Mini App

1. В @BotFather: `/newbot` → токен в `TELEGRAM_BOT_TOKEN`. Придумайте `TELEGRAM_WEBHOOK_SECRET` (например, `openssl rand -hex 16`).
2. `/newapp` (или Bot Settings → Configure Mini App) → адрес `https://ваш-домен/home?src=telegram`. Кнопка меню — тот же адрес.
3. Цены в звёздах — в `STARS_PRO_MONTH`, `STARS_PRO_YEAR`, `STARS_PRO_LIFETIME`. Пока они пустые, в Telegram показывается «Оплата скоро появится». Внутри Telegram подписка оплачивается только звёздами — так требуют правила Telegram, ссылок на оплату картой там нет.
4. Подключите вебхук (один раз, после `docker compose up -d`):

```bash
curl "https://api.telegram.org/bot<ТОКЕН>/setWebhook" \
  -d url=https://ваш-домен/api/telegram/webhook \
  -d secret_token=<TELEGRAM_WEBHOOK_SECRET> \
  -d 'allowed_updates=["message","pre_checkout_query"]'
```

Бот отвечает на `/start` кнопкой «Открыть Монтаж» и на `/paysupport` (обязательная команда для оплаты звёздами) адресом из `SUPPORT_EMAIL`.

## 5. MAX

Публиковать мини-аппы в MAX может только верифицированное юрлицо РФ — проверьте это до начала. Токен бота → `MAX_BOT_TOKEN`, адрес мини-аппа — `https://ваш-домен/home?src=max`. Платёжного API в MAX нет: кнопка оплаты открывает сайт в браузере уже вошедшим, оплата по СБП, PRO сразу виден в мини-аппе.

Один аккаунт везде: в «Ещё → Аккаунт» на сайте берётся код из 6 цифр и вводится в мини-аппе (или наоборот) — проекты и PRO становятся общими.

## 6. Резервные копии базы

```bash
docker compose exec db pg_dump -U montazh montazh | gzip > backup-$(date +%F).sql.gz
```

Поставьте это в cron раз в сутки. Данные пользователей в любом случае лежат и на их устройствах.

## 7. Без своего сервера

Только сайт и калькуляторы (без оплаты и синхронизации) можно выложить на Netlify — `netlify.toml` уже в репозитории. Экран оплаты в таком варианте сообщит, что оплата недоступна.
