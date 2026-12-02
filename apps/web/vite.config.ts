import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
      },
      devOptions: { enabled: false, type: 'module' },
      manifest: {
        name: 'Монтаж — расчёты электромонтажника',
        short_name: 'Монтаж',
        description: 'Сечение кабеля, автомат, УЗО, щит и справочник ПУЭ. Работает без сети.',
        lang: 'ru',
        id: '/',
        start_url: '/home?source=pwa',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0B0D0E',
        theme_color: '#0B0D0E',
        categories: ['productivity', 'utilities'],
        shortcuts: [
          { name: 'Сечение кабеля', url: '/calc/cable' },
          { name: 'Автомат защиты', url: '/calc/breaker' },
          { name: 'Конструктор щита', url: '/board' },
        ],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  build: { target: 'es2020', sourcemap: false },
  server: { proxy: { '/api': 'http://localhost:3000' } },
  ssr: { noExternal: [/^@montazh\//] },
});
