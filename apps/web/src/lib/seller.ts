/** Реквизиты продавца для оферты и чеков — задаются при деплое (.env), не в коде. */
const env = import.meta.env;
const or = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);

export const SELLER = {
  name: or(env.VITE_SELLER_NAME, '[ФИО или название продавца]'),
  status: or(env.VITE_SELLER_STATUS, '[самозанятый / ИП]'),
  inn: or(env.VITE_SELLER_INN, '[ИНН]'),
  email: or(env.VITE_SUPPORT_EMAIL, '[e-mail поддержки]'),
  site: or(env.VITE_SITE_URL, '[адрес сайта]'),
};
