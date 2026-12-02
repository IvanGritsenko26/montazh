/**
 * Проверка подписи initData мини-аппов. Алгоритм одинаковый у Telegram и MAX
 * (core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app,
 * dev.max.ru/docs/webapps/validation):
 *   secret = HMAC_SHA256(key="WebAppData", msg=BOT_TOKEN)
 *   hash   = hex(HMAC_SHA256(key=secret, msg=пары без hash, по алфавиту, "k=v" через \n))
 * Данным из initDataUnsafe на клиенте не верим — только этой проверке.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface MiniAppUser { id: string; firstName: string | null; username: string | null }
export interface VerifiedInitData { user: MiniAppUser; startParam: string | null; authDate: number }

export function signInitData(pairs: Record<string, string>, botToken: string): string {
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const check = Object.keys(pairs).filter((k) => k !== 'hash').sort().map((k) => `${k}=${pairs[k]}`).join('\n');
  return createHmac('sha256', secret).update(check).digest('hex');
}

export function verifyInitData(raw: string, botToken: string, maxAgeSec = 24 * 3600, now = Date.now()): VerifiedInitData | null {
  if (!botToken || !raw || raw.length > 8192) return null;
  const params = new URLSearchParams(raw);
  const pairs: Record<string, string> = {};
  for (const [k, v] of params) {
    if (k in pairs) return null; // каждый параметр — ровно один раз
    pairs[k] = v;
  }
  const hash = pairs.hash;
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  const expected = signInitData(pairs, botToken);
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(hash))) return null;
  const authDate = Number(pairs.auth_date);
  if (!Number.isFinite(authDate) || now / 1000 - authDate > maxAgeSec) return null;
  let u: { id?: unknown; first_name?: unknown; username?: unknown };
  try { u = JSON.parse(pairs.user ?? ''); } catch { return null; }
  if (u?.id == null) return null;
  return {
    user: { id: String(u.id), firstName: typeof u.first_name === 'string' ? u.first_name : null, username: typeof u.username === 'string' ? u.username : null },
    startParam: pairs.start_param ?? null,
    authDate,
  };
}
