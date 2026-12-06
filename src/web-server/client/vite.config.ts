import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Run from the project root (npm run web:dev / build), so every path is relative to this file.
export default defineConfig({
  root: here('.'),
  // In the project's node_modules, not a node_modules of its own here.
  cacheDir: here('../../../node_modules/.vite-web'),
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  build: {
    // Served by src/web-server/server.ts.
    outDir: here('../../../dist/web'),
    emptyOutDir: true,
  },
  server: {
    // Taken, Vite takes the next free port and prints it: give that to the app as "headlessBrowser.webUrl" in its settings file.
    port: 5173,
  },
})
