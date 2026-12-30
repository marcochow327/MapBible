import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createAnalyzerServer } from 'vite-bundle-analyzer'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function inferwayDevProxy(): Plugin {
  return {
    name: 'mapbible-inferway-dev-proxy',
    apply: 'serve',
    configureServer(server) {
      const syncEnv = () => {
        const env = loadEnv(server.config.mode, projectRoot, '')
        if (env.INFERWAY_API_KEY && !process.env.INFERWAY_API_KEY) {
          process.env.INFERWAY_API_KEY = env.INFERWAY_API_KEY
        }
        if (env.INFERWAY_BASE_URL && !process.env.INFERWAY_BASE_URL) {
          process.env.INFERWAY_BASE_URL = env.INFERWAY_BASE_URL
        }
      }
      syncEnv()
      server.middlewares.use('/.netlify/functions/inferway-chat', async (req, res) => {
        if (!process.env.INFERWAY_API_KEY) syncEnv()
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const body = Buffer.concat(chunks).toString('utf8')
        const mod = await server.ssrLoadModule('./netlify/functions/inferway-chat.mjs')
        const host = req.headers.host || 'localhost'
        const request = new Request(`http://${host}/.netlify/functions/inferway-chat`, {
          method: req.method || 'POST',
          headers: req.headers as Record<string, string>,
          body: req.method === 'POST' ? body : undefined,
        })
        const response: Response = await mod.default(request)
        res.statusCode = response.status
        response.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(await response.text())
      })
    },
  }
}

const projectRoot = path.dirname(fileURLToPath(import.meta.url))

function settingsVersion(): Plugin {
  const revision = process.env.COMMIT_REF || 'HEAD'
  const commitCount = execFileSync('git', ['rev-list', '--count', revision], {
    cwd: projectRoot,
    encoding: 'utf8',
  }).trim()

  if (!/^\d+$/.test(commitCount)) {
    throw new Error(`Could not determine Git commit count for settings version: ${revision}`)
  }

  const version = `v1.0.${commitCount}`

  return {
    name: 'mapbible-settings-version',
    transformIndexHtml(html) {
      return html.replace(/__APP_VERSION__/g, version)
    },
  }
}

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
      if (!worker.includes('__ZION_ASSET_COMMIT__')) {
        throw new Error('Production Service Worker is missing the Zion asset commit placeholder')
      }

      const revision = process.env.COMMIT_REF || 'HEAD'
      const commitRef = execFileSync(
        'git',
        ['rev-parse', '--verify', `${revision}^{commit}`],
        { cwd: projectRoot, encoding: 'utf8' },
      ).trim()
      if (!/^[a-f0-9]{40}$/i.test(commitRef)) {
        throw new Error(`Could not determine Git commit hash for Zion assets: ${revision}`)
      }

      const versionedWorker = worker
        .replace("'__BUILD_ID__'", JSON.stringify(buildId))
        .replace('__ZION_ASSET_COMMIT__', commitRef)
      await writeFile(workerPath, versionedWorker)
    },
  }
}

function pruneRedundantOnnxWasm(): Plugin {
  return {
    name: 'mapbible-prune-redundant-onnx-wasm',
    apply: 'build',
    generateBundle(_outputOptions, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/^assets\/ort-wasm-.*\.wasm$/i.test(fileName)) {
          delete bundle[fileName]
        }
      }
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
    allowedHosts: ['.trycloudflare.com'],
    open: true,
  },
  // Bundle analysis plugin
  // When ANALYZE=true is set, will analyze the bundle size
  plugins: [
    inferwayDevProxy(),
    settingsVersion(),
    pruneRedundantOnnxWasm(),
    versionServiceWorker(),
    ...(process.env.ANALYZE === 'true' ? [createAnalyzerServer()] : []),
  ],
})