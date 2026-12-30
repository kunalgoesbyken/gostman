import { defineConfig, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { createHash } from 'crypto'
import { readFileSync, writeFileSync } from 'fs'
import { LOCALE_CHUNK_PREFIX, localesPlugin } from './i18n/plugin.js'
import { EDITOR_PREFETCH_ID, ROUTE_PREFETCH_ID } from './src/lib/routePrefetch.js'
import { CLIENT_ROUTE, DOCS_ENTRY, PAGE_ENTRIES, SITE_ENTRY, TOOLS_ENTRY, chunkClosure, siteMeta, webDefine, workerOptions } from './site.config.js'
import { installScripts } from './install-scripts.js'
import { regexVFlag } from './regex-v-flag.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

function renameHtmlEntry(from, to) {
  return {
    name: 'rename-html-entry',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const asset = bundle[from]
      if (!asset) return
      delete bundle[from]
      asset.fileName = to
      bundle[to] = asset
    },
  }
}

function serveWebEntryInDev(entry) {
  return {
    name: 'serve-web-entry-in-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (!req.url) return next()
        const [pathname] = req.url.split('?')
        const isAsset = /\.[^/]+$/.test(pathname)
        const isInternal = pathname.startsWith('/@') || pathname.startsWith('/node_modules/')
        const isApi = pathname.startsWith('/api/')
        if (!isAsset && !isInternal && !isApi) {
          req.url = `/${entry}${req.url.slice(pathname.length)}`
        }
        next()
      })
    },
  }
}

const noindexed = (html) =>
  String(html)
    .replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, follow" />')
    .replace(/<link rel="canonical"[^>]*>\s*/, '')

const withLinks = (html, links) => String(html).replace('</head>', `${links.join('\n')}\n</head>`)

const withDeferredLinks = (html, id, links) => withLinks(html, [`<template id="${id}">${links.join('')}</template>`])

const dynamicEntryOf = (chunks, module) => {
  const moduleId = normalizePath(resolve(__dirname, module))
  return chunks.find((chunk) => chunk.isDynamicEntry && moduleId in chunk.modules)
}

function chunksBeyondEntry(bundle, module) {
  const chunks = Object.values(bundle).filter((item) => item.type === 'chunk')
  const target = dynamicEntryOf(chunks, module)
  if (!target) return null
  const loaded = new Set(chunks.filter((chunk) => chunk.isEntry && !PAGE_ENTRIES.includes(chunk.name)).flatMap((chunk) => [...chunkClosure(bundle, chunk.fileName)]))
  return [...chunkClosure(bundle, target.fileName)].filter((fileName) => !loaded.has(fileName))
}

const modulePreload = (fileName) => `<link rel="modulepreload" crossorigin href="/${fileName}">`

const prefetchesOf = (bundle, files) => [
  ...files.flatMap((fileName) => [...(bundle[fileName].viteMetadata?.importedCss ?? [])]).map((fileName) => `<link rel="prefetch" as="style" href="/${fileName}">`),
  ...files.map((fileName) => `<link rel="prefetch" as="script" crossorigin href="/${fileName}">`),
]

function preloadedRoutePage(route, module) {
  return {
    name: 'preloaded-route-page',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = chunksBeyondEntry(bundle, module)
      const page = bundle['index.html']
      if (!files || !page) return
      const styles = files.flatMap((fileName) => [...(bundle[fileName].viteMetadata?.importedCss ?? [])])
      const preloads = [...styles.map((fileName) => `<link rel="stylesheet" href="/${fileName}">`), ...files.map(modulePreload)]
      this.emitFile({ type: 'asset', fileName: `${route}/index.html`, source: withLinks(noindexed(page.source), preloads) })
      page.source = withDeferredLinks(page.source, ROUTE_PREFETCH_ID, prefetchesOf(bundle, files))
    },
  }
}

function prefetchedOnRoute(route, routeModule, module) {
  return {
    name: 'prefetched-on-route',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = chunksBeyondEntry(bundle, module)
      const page = bundle[`${route}/index.html`]
      if (!files || !page) return
      const loaded = new Set(chunksBeyondEntry(bundle, routeModule) ?? [])
      page.source = withDeferredLinks(page.source, EDITOR_PREFETCH_ID, prefetchesOf(bundle, files.filter((fileName) => !loaded.has(fileName))))
    },
  }
}

function preloadedOnLanding(module) {
  return {
    name: 'preloaded-on-landing',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = chunksBeyondEntry(bundle, module)
      const page = bundle['index.html']
      if (!files || !page) return
      page.source = withLinks(page.source, files.map(modulePreload))
    },
  }
}

const SHARED_RUNTIME_MODULE = '/node_modules/react-dom/cjs/'

const FIRST_SCREEN_MODULES = [
  'src/components/Workspace.jsx',
  'src/lib/backend/web.js',
  'src/components/sidebar/sidebarLists.js',
  'src/components/ui/CommandPalette.jsx',
  'src/components/request/CodeEditor.jsx',
]

const chunkFileName = (chunk) =>
  chunk.moduleIds.some((id) => id.includes(SHARED_RUNTIME_MODULE)) ? 'assets/react.[hash].js' : 'assets/[name].[hash].js'

const LANDING_MODULE = 'src/components/LandingPage.jsx'

const chunksOf = (bundle) => Object.values(bundle).filter((item) => item.type === 'chunk')

const stylesOf = (bundle, scripts) => scripts.flatMap((fileName) => [...(bundle[fileName].viteMetadata?.importedCss ?? [])])

const appEntries = (chunks) => chunks.filter((chunk) => chunk.isEntry && !PAGE_ENTRIES.includes(chunk.name))

function firstScreenAssets(bundle) {
  const chunks = chunksOf(bundle)
  const lazyRoots = FIRST_SCREEN_MODULES.map((module) => {
    const chunk = dynamicEntryOf(chunks, module)
    if (!chunk) throw new Error(`${module} is not a lazy chunk, so the service worker cannot precache it`)
    return chunk
  })
  const scripts = [...new Set([...appEntries(chunks), ...lazyRoots].flatMap((chunk) => [...chunkClosure(bundle, chunk.fileName)]))]
  return [...scripts, ...stylesOf(bundle, scripts)]
}

function reachableChunks(bundle, fileNames, isExcluded, seen = new Set()) {
  fileNames.forEach((fileName) => {
    if (seen.has(fileName) || isExcluded(fileName)) return
    seen.add(fileName)
    const { imports, dynamicImports } = bundle[fileName]
    reachableChunks(bundle, [...imports, ...dynamicImports], isExcluded, seen)
  })
  return seen
}

function laterAssets(bundle, firstScreen) {
  const chunks = chunksOf(bundle)
  const landing = dynamicEntryOf(chunks, LANDING_MODULE)
  const isLeftOut = (fileName) => bundle[fileName].name.startsWith(LOCALE_CHUNK_PREFIX) || fileName === landing?.fileName
  const scripts = [...reachableChunks(bundle, appEntries(chunks).map((chunk) => chunk.fileName), isLeftOut)]
  const workers = Object.values(bundle).filter((item) => item.type === 'asset' && item.fileName.endsWith('.js')).map((item) => item.fileName)
  const known = new Set(firstScreen)
  return [...scripts, ...workers, ...stylesOf(bundle, scripts)].filter((fileName) => !known.has(fileName))
}

const manifestOf = (fileNames) => [...new Set(fileNames)].map((fileName) => `/${fileName}`).sort()

function stampServiceWorker() {
  let precache = []
  let later = []
  let outDir = ''
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    writeBundle(options, bundle) {
      outDir = options.dir
      const firstScreen = firstScreenAssets(bundle)
      precache = manifestOf(firstScreen)
      later = manifestOf(laterAssets(bundle, firstScreen))
    },
    closeBundle() {
      if (!outDir) return
      const file = resolve(outDir, 'sw.js')
      const buildId = createHash('sha1').update([...precache, ...later].join(',')).digest('hex').slice(0, 10)
      const source = readFileSync(file, 'utf8')
        .replace('__BUILD_ID__', buildId)
        .replace('__BUILD_ASSETS__', JSON.stringify(precache))
        .replace('__LATER_ASSETS__', JSON.stringify(later))
      writeFileSync(file, source)
    },
  }
}

const define = await webDefine()

export default defineConfig({
  define,
  worker: workerOptions,
  plugins: [
    react(),
    localesPlugin(),
    serveWebEntryInDev('index-web.html'),
    renameHtmlEntry('index-web.html', 'index.html'),
    preloadedRoutePage(CLIENT_ROUTE, 'src/components/Workspace.jsx'),
    prefetchedOnRoute(CLIENT_ROUTE, 'src/components/Workspace.jsx', 'src/components/request/CodeEditor.jsx'),
    preloadedOnLanding('src/components/LandingPage.jsx'),
    stampServiceWorker(),
    installScripts(),
    regexVFlag(),
    siteMeta(),
  ],
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: { index: resolve(__dirname, 'index-web.html'), [DOCS_ENTRY]: resolve(__dirname, 'src/docs-main.jsx'), [SITE_ENTRY]: resolve(__dirname, 'src/site-main.js'), [TOOLS_ENTRY]: resolve(__dirname, 'src/tools-main.jsx') },
      output: {
        entryFileNames: (chunk) => (PAGE_ENTRIES.includes(chunk.name) ? `assets/${chunk.name}.[hash].js` : 'assets/index.[hash].js'),
        chunkFileNames: chunkFileName,
        assetFileNames: (assetInfo) =>
          assetInfo.name === 'index-web.css'
            ? 'assets/index.[hash][extname]'
            : 'assets/[name].[hash][extname]',
      },
    },
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'es2022',
    },
  },
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/api/proxy': { target: process.env.GOSTMAN_PROXY_TARGET || 'http://localhost:8787', xfwd: true }
    }
  }
})
