/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
interface ImportMetaEnv { readonly VITE_YM_ID?: string }
interface ImportMetaEnv {
  readonly VITE_SUPPORT_TG?: string;
  readonly VITE_SUPPORT_EMAIL?: string;
  readonly VITE_SELLER_NAME?: string;
  readonly VITE_SELLER_STATUS?: string;
  readonly VITE_SELLER_INN?: string;
  readonly VITE_SELLER_OGRNIP?: string;
  readonly VITE_SUPPORT_PHONE?: string;
  readonly VITE_SITE_URL?: string;
  readonly VITE_API_URL?: string;
}
