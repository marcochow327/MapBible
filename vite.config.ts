import { createViteBundleAnalyzer } from 'vite-bundle-analyzer'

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
  plugins: process.env.ANALYZE === 'true' ? [createViteBundleAnalyzer()] : [],
})