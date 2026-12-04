/** Реквизиты продавца для оферты и подвала. Публичные данные ИП; .env может их переопределить. */
const env = import.meta.env;
const or = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);

export const SELLER = {
  name: or(env.VITE_SELLER_NAME, 'ИП Гриценко Иван Владимирович'),
  status: or(env.VITE_SELLER_STATUS, 'индивидуальный предприниматель'),
  inn: or(env.VITE_SELLER_INN, '230211676402'),
  ogrnip: or(env.VITE_SELLER_OGRNIP, '326265100112034'),
  email: or(env.VITE_SUPPORT_EMAIL, '[e-mail поддержки]'),
  site: or(env.VITE_SITE_URL, 'https://сп52.рф'),
  phone: or(env.VITE_SUPPORT_PHONE, ''),
};
