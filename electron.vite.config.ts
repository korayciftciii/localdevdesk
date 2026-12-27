import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'

// CSP yalnızca production build'e eklenir (dev modunda Vite HMR inline script kullanır).
const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; script-src 'self'; font-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: appimg: blob:; media-src blob:; frame-src blob:; object-src blob:"
      },
      injectTo: 'head-prepend'
    }
  ]
}

export default defineConfig({
  // Kurulu uygulama verisini ve .env dosyasını bu klasörden okur.
  main: { define: { __PROJECT_DIR__: JSON.stringify(import.meta.dirname) } },
  preload: {},
  renderer: {
    resolve: { alias: { '@': resolve('src/renderer/src'), '@shared': resolve('src/shared') } },
    plugins: [react(), tailwindcss(), csp]
  }
})
