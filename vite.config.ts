import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Version affichée dans Réglages : numéro du paquet, date de construction et commit (en ligne).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
const built = new Date().toISOString().slice(0, 16).replace('T', ' ')
const commit = (process.env.GITHUB_SHA ?? '').slice(0, 7)

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(`${pkg.version} · ${built} UTC${commit ? ` · ${commit}` : ''}`) },
  // Chemins relatifs : l'application marche à la racine d'un domaine comme dans un sous-dossier.
  base: './',
  plugins: [
    react(),
    VitePWA({
      // « prompt » : jamais de rechargement surprise au milieu d'une séance.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon-v3.png'],
      manifest: {
        name: 'Sunrise, carnet d’entraînement',
        short_name: 'Sunrise',
        description: 'Programmer, enregistrer et analyser ses séances de sport.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F5F5F4',
        theme_color: '#F5F5F4',
        icons: [
          { src: 'icon-192-v3.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512-v3.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-v3.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,mp4}'],
        globIgnores: ['**/*latin-ext*', '**/*vietnamese*'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 700 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 30000 },
})