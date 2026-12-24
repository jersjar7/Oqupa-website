import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
const h = (f: string) => path.resolve(__dirname, 'harness', f)
export default defineConfig({
  root: __dirname,
  plugins: [react(), tailwindcss()],
  define: { __LEGAL_LAST_UPDATED__: '"x"' },
  resolve: { alias: [
    { find: /^.*\/studioVideoApi$/, replacement: h('api.ts') },
    { find: /^.*\/videoListings$/, replacement: h('listings.ts') },
    { find: /^.*\/studioCreditsService$/, replacement: h('credits.ts') },
    { find: '@/stores/authStore', replacement: h('auth.ts') },
    { find: /^.*\/profilePhotoSwitch$/, replacement: h('photo.ts') },
    { find: '@', replacement: path.resolve(__dirname, 'src') },
  ] },
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
})
