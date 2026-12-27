import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: { dashboard: resolve('index.html'), widget: resolve('widget.html') },
      output: {
        chunkFileNames: 'assets/shared-[hash].js',
        assetFileNames: asset => asset.names.some(name => name.endsWith('.css'))
          ? 'assets/styles-[hash][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
})
