import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// The installed app's name comes from Vercel settings, so each shop gets its own name:
//   VITE_APP_NAME        e.g. "Bajrang Dev Wheel Care"
//   VITE_APP_SHORT_NAME  e.g. "BDWC Billing" (shown under the icon, keep it short)
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const appName = env.VITE_APP_NAME?.trim() || 'Shop Billing';
  const shortName = env.VITE_APP_SHORT_NAME?.trim() || appName.slice(0, 12);
  return {
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: appName === 'Shop Billing' ? appName : `${appName} — Billing`,
        short_name: shortName,
        description: `GST billing for ${appName}`,
        start_url: '/',
        display: 'standalone',
        background_color: '#f4f5f7',
        theme_color: '#1f2937',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // app shell works offline; data always comes live from the cloud
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api/],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 3000 },
  test: { include: ['src/**/*.test.ts'] },
};
});
