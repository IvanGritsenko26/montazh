/**
 * Т-Банк интернет-эквайринг (СБП и карты). Перенесено из reference/payments/tbank.ts:
 * подпись Token, чек 54-ФЗ, Init, GetState, проверка вебхука.
 * Налоговые поля чека берутся только из окружения (TBANK_TAXATION, TBANK_FFD_VERSION).
 */
import { createHash, timingSafeEqual } from 'node:crypto';

export interface TBankConfig { terminalKey: string; password: string; taxation: string; ffdVersion: string; apiUrl: string }

/** Token: без вложенных объектов, + Password, сортировка по ключам, конкатенация значений, sha256. Булевы — строчными. */
export function calcToken(params: Record<string, unknown>, password: string): string {
  const dict: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === 'Token' || v == null || typeof v === 'object') continue;
    dict[k] = typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v);
  }
  dict['Password'] = password;
  const concat = Object.keys(dict).sort().map((k) => dict[k]).join('');
  return createHash('sha256').update(concat, 'utf8').digest('hex');
}

export function tokenEquals(a: string, b: string): boolean {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  try { return timingSafeEqual(Buffer.from(a), Buffer.from(b)); } catch { return false; }
}

const FFD: Record<string, '1.05' | '1.2'> = { '1.05': '1.05', '105': '1.05', '1.2': '1.2', '12': '1.2' };

export function buildReceipt(itemName: string, amountRub: number, email: string, taxation: string, ffdRaw: string): Record<string, unknown> {
  const ffd = FFD[ffdRaw.replace(',', '.')];
  if (!taxation || !ffd) throw new Error('Чек 54-ФЗ не настроен: задайте TBANK_TAXATION и TBANK_FFD_VERSION (значения с терминала)');
  const kop = Math.round(amountRub * 100);
  const item: Record<string, unknown> = {
    Name: itemName.slice(0, 128), Price: kop, Quantity: 1, Amount: kop, Tax: 'none',
    PaymentMethod: 'full_payment', PaymentObject: 'service',
  };
  if (ffd === '1.2') item['MeasurementUnit'] = 'шт';
  return { Taxation: taxation, FfdVersion: ffd, Email: email, Items: [item] };
}

export async function tbankInit(cfg: TBankConfig, o: {
  orderId: string; amountRub: number; description: string; email: string;
  notificationUrl: string; successUrl: string; failUrl: string; sbp: boolean;
}): Promise<{ paymentId: string; paymentUrl: string | null }> {
  if (!o.email) throw new Error('Чеку 54-ФЗ нужен e-mail плательщика');
  const body: Record<string, unknown> = {
    TerminalKey: cfg.terminalKey,
    Amount: Math.round(o.amountRub * 100),
    OrderId: o.orderId,
    Description: o.description.slice(0, 250),
    PayType: 'O',
    NotificationURL: o.notificationUrl,
    SuccessURL: o.successUrl,
    FailURL: o.failUrl,
  };
  body['DATA'] = { Email: o.email, ...(o.sbp ? { QR: 'true' } : {}) };
  body['Token'] = calcToken(body, cfg.password);
  body['Receipt'] = buildReceipt(o.description, o.amountRub, o.email, cfg.taxation, cfg.ffdVersion);
  const res = await fetch(`${cfg.apiUrl}/v2/Init`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json()) as { Success?: boolean; PaymentId?: string | number; PaymentURL?: string; Message?: string; Details?: string };
  if (!data.Success || !data.PaymentId) throw new Error(data.Message || data.Details || 'Т-Банк: не удалось создать платёж');
  return { paymentId: String(data.PaymentId), paymentUrl: data.PaymentURL ?? null };
}

export async function tbankGetState(cfg: TBankConfig, paymentId: string): Promise<string> {
  const body: Record<string, unknown> = { TerminalKey: cfg.terminalKey, PaymentId: paymentId };
  body['Token'] = calcToken(body, cfg.password);
  const res = await fetch(`${cfg.apiUrl}/v2/GetState`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json()) as { Success?: boolean; Status?: string; Message?: string };
  if (!data.Success) throw new Error(data.Message || 'Т-Банк: GetState не выполнен');
  return data.Status ?? 'NEW';
}

export function mapTBankStatus(s: string): 'pending' | 'paid' | 'canceled' {
  if (s === 'CONFIRMED') return 'paid';
  if (s === 'REJECTED' || s === 'CANCELED' || s === 'DEADLINE_EXPIRED') return 'canceled';
  return 'pending';
}
