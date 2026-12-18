import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { fileURLToPath, URL } from 'node:url'

// 构建期校验管线在 M1 后接入（TDD §7.1）；本配置先保证开发体验
export default defineConfig({
  plugins: [vue(), UnoCSS()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Scene 按内容页惰性分包（TDD §4.9：内容页增量 chunk ≤ 60KB gzip）
        manualChunks(id) {
          if (id.includes('/src/scenes/')) {
            const m = id.match(/scenes\/([^/]+)\//)
            if (m) return `scene-${m[1]}`
          }
        },
      },
    },
  },
})
