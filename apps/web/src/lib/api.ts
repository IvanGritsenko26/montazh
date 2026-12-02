/**
 * Запросы к серверу «Монтажа». Сессия — httpOnly-cookie, токена в JS нет.
 * Без сети или без сервера калькуляторы и данные работают как раньше.
 */
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

const TOKEN_KEY = 'montazh-token';
/** В мини-аппе cookie может не дойти (iframe Telegram Web) — тогда сессия идёт заголовком. */
export function setApiToken(token: string | null): void {
  try { if (token) sessionStorage.setItem(TOKEN_KEY, token); else sessionStorage.removeItem(TOKEN_KEY); } catch { /* ничего */ }
}
function authHeader(): Record<string, string> {
  try { const t = sessionStorage.getItem(TOKEN_KEY); return t ? { Authorization: `Bearer ${t}` } : {}; } catch { return {}; }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      credentials: 'include',
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...authHeader() },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте интернет.');
  }
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('application/json') ? await res.json().catch(() => null) : null;
  if (!res.ok || data === null) {
    const msg = (data as { error?: string } | null)?.error ?? (res.status >= 500 || data === null ? 'Сервер недоступен. Попробуйте позже.' : 'Ошибка запроса');
    throw new ApiError(res.status, msg);
  }
  return data as T;
}
