import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/GT_trainer/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        id: '/GT_trainer/',
        name: 'GT Trainer',
        short_name: 'GT Trainer',
        description: 'Guitar fretboard practice / 吉他指板找音练习',
        lang: 'zh',
        start_url: '/GT_trainer/',
        scope: '/GT_trainer/',
        display: 'standalone',
        background_color: '#f6f4ed',
        theme_color: '#176b60',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      },
      workbox: {
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // alphaTab runs with useWorkers=false, so its emitted worker chunk is never fetched.
        // Built-in CC stems (public/stems) are downloaded only when the user asks and then kept in IndexedDB.
        globIgnores: ['**/alphaTab.worker-*.js', 'stems/**'],
        navigateFallback: 'index.html',
        navigateFallbackAllowlist: [/^\/GT_trainer\//]
      }
    })
  ],
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'], environment: 'node' }
});
