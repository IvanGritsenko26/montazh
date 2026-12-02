/** Настройки сервера из окружения. Секреты — только здесь, никогда в клиенте. */
export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  /** Публичный адрес сайта: для SuccessURL/NotificationURL платёжных систем */
  siteUrl: string;
  cookieSecure: boolean;
  tbank: { terminalKey: string; password: string; taxation: string; ffdVersion: string; apiUrl: string } | null;
  yookassa: { shopId: string; secretKey: string } | null;
  telegramBotToken: string;
  maxBotToken: string;
  /** Демо-оплата без ключей: только вне production или при DEMO_PAYMENTS=1 */
  demoPayments: boolean;
  /** Секрет вебхука бота (заголовок X-Telegram-Bot-Api-Secret-Token) */
  telegramWebhookSecret: string;
  /** Цены в Telegram Stars — утверждает владелец; пока не заданы, оплаты в Telegram нет */
  starsPrices: { month: number; year: number; lifetime: number } | null;
  supportEmail: string;
}

const env = (k: string) => process.env[k]?.trim() ?? '';

function stars(): Config['starsPrices'] {
  const m = Number(env('STARS_PRO_MONTH')), y = Number(env('STARS_PRO_YEAR')), l = Number(env('STARS_PRO_LIFETIME'));
  return m > 0 && y > 0 && l > 0 ? { month: Math.round(m), year: Math.round(y), lifetime: Math.round(l) } : null;
}

export function loadConfig(): Config {
  const jwtSecret = env('JWT_SECRET');
  if (!jwtSecret && process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET не задан');
  const tk = env('TBANK_TERMINAL_KEY');
  const tp = env('TBANK_PASSWORD');
  const ys = env('YOOKASSA_SHOP_ID');
  const yk = env('YOOKASSA_SECRET_KEY');
  return {
    port: Number(env('PORT') || 3000),
    databaseUrl: env('DATABASE_URL') || 'postgresql://montazh:montazh@localhost:5432/montazh',
    jwtSecret: jwtSecret || 'dev-secret-only-for-local-runs',
    siteUrl: (env('SITE_URL') || 'http://localhost:5173').replace(/\/$/, ''),
    cookieSecure: env('SITE_URL').startsWith('https://'),
    tbank: tk && tp ? { terminalKey: tk, password: tp, taxation: env('TBANK_TAXATION'), ffdVersion: env('TBANK_FFD_VERSION'), apiUrl: env('TBANK_API_URL') || 'https://securepay.tinkoff.ru' } : null,
    yookassa: ys && yk ? { shopId: ys, secretKey: yk } : null,
    telegramBotToken: env('TELEGRAM_BOT_TOKEN'),
    maxBotToken: env('MAX_BOT_TOKEN'),
    telegramWebhookSecret: env('TELEGRAM_WEBHOOK_SECRET'),
    starsPrices: stars(),
    supportEmail: env('SUPPORT_EMAIL'),
    demoPayments: env('DEMO_PAYMENTS') === '1' || (process.env.NODE_ENV !== 'production' && env('DEMO_PAYMENTS') !== '0'),
  };
}
