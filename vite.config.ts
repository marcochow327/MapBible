import { defineConfig, type PluginOption } from 'vite'
import { cpSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))

// The app still loads several classic (non-module) scripts and fetches
// data files at runtime by relative path (src/*.js, json/*, asset/*).
// Vite doesn't bundle those, so copy them into the build output.
function copyStaticRuntimeFiles(): PluginOption {
  const entries = ['asset', 'json', 'src', '_headers']
  return {
    name: 'copy-static-runtime-files',
    apply: 'build',
    closeBundle() {
      const outDir = resolve(root, 'dist')
      for (const entry of entries) {
        const from = resolve(root, entry)
        if (!existsSync(from)) continue
        cpSync(from, resolve(outDir, entry), {
          recursive: true,
          // Skip TypeScript sources; they aren't served to the browser.
          filter: (path) => !path.endsWith('.ts'),
        })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(async () => {
  const plugins: PluginOption[] = [copyStaticRuntimeFiles()]

  // Bundle analysis plugin (optional).
  // Run with ANALYZE=true after installing `vite-bundle-analyzer`.
  if (process.env.ANALYZE === 'true') {
    const analyzerPkg = 'vite-bundle-analyzer'
    const { analyzer } = await import(analyzerPkg)
    plugins.push(analyzer())
  }

  return {
    base: './',
    build: {
      outDir: 'dist',
      rollupOptions: {
        input: 'index.html',
      },
    },
    server: {
      open: true,
    },
    plugins,
  }
})
