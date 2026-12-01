import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createAnalyzerServer } from 'vite-bundle-analyzer'
import { defineConfig, type Plugin } from 'vite'

const projectRoot = path.dirname(fileURLToPath(import.meta.url))

async function collectFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const nestedFiles = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name)
    return entry.isDirectory() ? collectFiles(entryPath) : [entryPath]
  }))

  return nestedFiles.flat()
}

function versionServiceWorker(): Plugin {
  return {
    name: 'mapbible-service-worker-build-id',
    apply: 'build',
    async writeBundle(outputOptions) {
      const outputDirectory = path.resolve(projectRoot, outputOptions.dir || 'dist')
      const workerPath = path.join(outputDirectory, 'service-worker.js')
      const files = (await collectFiles(outputDirectory))
        .filter(file => file !== workerPath)
        .sort()
      const hash = createHash('sha256')

      for (const file of files) {
        hash.update(path.relative(outputDirectory, file))
        hash.update(await readFile(file))
      }

      const buildId = hash.digest('hex').slice(0, 12)
      const worker = await readFile(workerPath, 'utf8')
      if (!worker.includes("'__BUILD_ID__'")) {
        throw new Error('Production Service Worker is missing the build ID placeholder')
      }

      await writeFile(workerPath, worker.replace("'__BUILD_ID__'", JSON.stringify(buildId)))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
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
  // Bundle analysis plugin
  // When ANALYZE=true is set, will analyze the bundle size
  plugins: [
    versionServiceWorker(),
    ...(process.env.ANALYZE === 'true' ? [createAnalyzerServer()] : []),
  ],
})