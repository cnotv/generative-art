import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import wasm from 'vite-plugin-wasm'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { sentryVitePlugin } from '@sentry/vite-plugin'

const packages = [
  'animation',
  'rig',
  'threejs',
  'audio',
  'game',
  'controls',
  'recording',
  'logic',
  'multiplayer-p2p',
  'multiplayer-client',
  'multiplayer-server',
  'dictionary',
  'chat',
  'canvas-editor',
  'history'
]
// The leading dot allows cnotv.xyz and every subdomain: lab, games, strudel and test all reach
// a `vite preview` container, which rejects any Host header it does not list.
const allowedHosts = ['.cnotv.xyz', 'cnotv.github.io']

// The starters are standalone Vite apps, and the playground also runs them in a frame. The dev
// server already serves any HTML below the root; a build only emits theirs if it is an entry.
const playableExamples = ['platformer-starter', 'runner-starter']

const playableExampleInputs = Object.fromEntries(
  playableExamples.map((example) => [
    example,
    fileURLToPath(new URL(`./examples/${example}/index.html`, import.meta.url))
  ])
)

const packageAliases = Object.fromEntries(
  packages.map((package_) => [
    `@webgamekit/${package_}`,
    fileURLToPath(new URL(`./packages/${package_}/src/index.ts`, import.meta.url))
  ])
)

// The device orientation and fullscreen APIs only work in a secure context, so reaching the
// dev server from a phone over the LAN needs HTTPS. Opt in with VITE_HTTPS=1 (pnpm dev:mobile)
// rather than always, since the self-signed certificate costs a browser warning on every start.
const useHttps = process.env.VITE_HTTPS === '1'

// Maps are uploaded and then removed from dist, so the served site never exposes them.
// Without all three values the build still works: nothing is uploaded and a warning says why.
const { SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_PROJECT, VITE_SENTRY_RELEASE } = process.env
const canUploadSourceMaps = Boolean(SENTRY_AUTH_TOKEN && SENTRY_ORG && SENTRY_PROJECT)
if (!canUploadSourceMaps) {
  console.warn(
    'SENTRY_AUTH_TOKEN, SENTRY_ORG or SENTRY_PROJECT is not set: source maps are not uploaded to Sentry'
  )
}
const sentryUploadPlugins = canUploadSourceMaps
  ? [
      sentryVitePlugin({
        authToken: SENTRY_AUTH_TOKEN,
        org: SENTRY_ORG,
        project: SENTRY_PROJECT,
        release: { name: VITE_SENTRY_RELEASE },
        sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] }
      })
    ]
  : []

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [vue(), wasm(), ...(useHttps ? [basicSsl()] : []), ...sentryUploadPlugins],
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      ...Object.entries(packageAliases).map(([find, replacement]) => ({ find, replacement }))
    ],
    dedupe: ['three']
  },
  css: {
    preprocessorOptions: {
      // Use Dart Sass's modern compiler API; the default legacy JS API is
      // deprecated (https://sass-lang.com/d/legacy-js-api) and removed in Sass 2.
      scss: {
        api: 'modern-compiler'
      }
    }
  },
  worker: {
    // Vite's default worker format is `iife`, which cannot code-split and so would inline
    // the HEIF decoder into the converter worker for everyone. ES workers let it stay a
    // separate chunk, fetched only when a HEIF file actually turns up.
    format: 'es'
  },
  build: {
    target: 'esnext',
    sourcemap: true,
    rollupOptions: {
      treeshake: false,
      input: {
        app: fileURLToPath(new URL('./index.html', import.meta.url)),
        ...playableExampleInputs
      }
    }
  },
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d-compat', 'trystero', 'trystero/nostr']
  },
  server: {
    allowedHosts
  },
  preview: {
    allowedHosts
  }
})
