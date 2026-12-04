/**
 * ЮKassa — основной провайдер (договор через агрегатор): СБП и карты. Статус платежа после вебхука всегда
 * перепроверяется запросом GET /payments/{id} (вебхуку на слово не верим).
 */
import { randomUUID } from 'node:crypto';

export interface YooConfig { shopId: string; secretKey: string }
const API = 'https://api.yookassa.ru/v3';
const auth = (c: YooConfig) => 'Basic ' + Buffer.from(`${c.shopId}:${c.secretKey}`).toString('base64');

export async function yooCreate(cfg: YooConfig, o: { orderId: string; amountRub: number; description: string; email: string; returnUrl: string; sbp?: boolean }):
  Promise<{ paymentId: string; paymentUrl: string | null }> {
  const value = o.amountRub.toFixed(2);
  const res = await fetch(`${API}/payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: auth(cfg), 'Idempotence-Key': randomUUID() },
    body: JSON.stringify({
      amount: { value, currency: 'RUB' },
      capture: true,
      // СБП — сразу QR/выбор банка; без указания способа ЮKassa покажет все подключённые (карты, SberPay, T-Pay)
      ...(o.sbp ? { payment_method_data: { type: 'sbp' } } : {}),
      confirmation: { type: 'redirect', return_url: o.returnUrl },
      description: o.description.slice(0, 128),
      metadata: { orderId: o.orderId },
      receipt: {
        customer: { email: o.email },
        items: [{ description: o.description.slice(0, 128), quantity: '1.00', amount: { value, currency: 'RUB' }, vat_code: 1, payment_mode: 'full_payment', payment_subject: 'service' }],
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json()) as { id?: string; confirmation?: { confirmation_url?: string }; description?: string };
  if (!res.ok || !data.id) throw new Error(data.description || 'ЮKassa: не удалось создать платёж');
  return { paymentId: data.id, paymentUrl: data.confirmation?.confirmation_url ?? null };
}

export async function yooStatus(cfg: YooConfig, paymentId: string): Promise<{ status: string; orderId?: string }> {
  const res = await fetch(`${API}/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: auth(cfg) }, signal: AbortSignal.timeout(15000) });
  const data = (await res.json()) as { status?: string; metadata?: { orderId?: string } };
  return { status: data.status ?? 'pending', orderId: data.metadata?.orderId };
}

export function mapYooStatus(s: string): 'pending' | 'paid' | 'canceled' {
  if (s === 'succeeded') return 'paid';
  if (s === 'canceled') return 'canceled';
  return 'pending';
}
