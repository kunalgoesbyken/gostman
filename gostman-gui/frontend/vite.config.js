import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve, dirname} from 'path'
import {readFileSync} from 'fs'
import {fileURLToPath} from 'url'
import {siteDefine, workerOptions} from './site.config.js'
import {localesPlugin} from './i18n/plugin.js'
import {regexVFlag} from './regex-v-flag.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

const DESKTOP_PUBLIC_FILES = ['theme-boot.js', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png']

function desktopPublicFiles() {
  return {
    name: 'desktop-public-files',
    apply: 'build',
    generateBundle() {
      for (const fileName of DESKTOP_PUBLIC_FILES) {
        this.emitFile({type: 'asset', fileName, source: readFileSync(resolve(__dirname, 'public', fileName))})
      }
    },
  }
}

export default defineConfig({
  define: siteDefine,
  plugins: [react(), localesPlugin(), desktopPublicFiles(), regexVFlag()],
  cacheDir: 'node_modules/.vite-desktop',
  worker: workerOptions,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'es2022',
    rollupOptions: {
      input: resolve(__dirname, 'index.html'),
    },
  },
  esbuild: {
    target: 'es2022'
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'es2022'
    }
  }
})
