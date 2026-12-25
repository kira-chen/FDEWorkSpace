import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  base: './',
  server: { host: '127.0.0.1', port: 5186, strictPort: true },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/exceljs/')) return 'excel'
          if (id.includes('/element-plus/')) return 'element'
        },
      },
    },
  },
  test: { environment: 'jsdom', include: ['tests/*.spec.js'] },
})
