import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), {
      name: 'local-mock-api-boundary',
      configureServer(server) {
        if (env.VITE_USE_MOCK !== 'false') server.middlewares.use('/api', (_req, res) => {
          res.statusCode = 404
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ code: 'MOCK_WORKER_REQUIRED', detail: 'Mock API requires the local service worker.' }))
        })
      },
    }],
    server: {
      port: 50808,
      proxy: env.VITE_USE_MOCK === 'false' ? {
        '/api': {
          target: env.VITE_PROXY_TARGET || 'https://digitalvault-api-latest-1.onrender.com',
          changeOrigin: true,
          secure: true,
          // Development boundary: old shared Auth must not forward a restored mock session.
          bypass(req) {
            if (/^Bearer\s+mock-/i.test(req.headers.authorization || '') || /\/auth\/refresh-token(?:\?|$)/.test(req.url)) return false
          },
        },
        // SignalR (chat trong hồ sơ) — cần ws để chuyển tiếp WebSocket.
        '/hubs': {
          target: env.VITE_PROXY_TARGET || 'https://digitalvault-api-latest-1.onrender.com',
          changeOrigin: true,
          secure: true,
          ws: true,
        },
      } : {},
    },
    test: {
      // Ignore archived checkouts under .idea; test this workspace's source only.
      include: ['src/**/*.test.{js,jsx}'],
      environment: 'jsdom',
      // Bound concurrent jsdom/MSW workers; default CPU-count fan-out starves DOM waits locally.
      maxWorkers: 2,
      globals: true,
      setupFiles: ['./src/test/setup.js'],
      css: false,
      // Test luồng giao diện gõ nhiều ký tự bằng userEvent, cần dài hơn mặc định 5s.
      testTimeout: 20000,
      // Test luôn chạy với API giả (msw/node) theo hợp đồng /api/v1, không phụ thuộc .env của máy.
      env: { VITE_API_BASE_URL: '/api/v1', VITE_USE_MOCK: 'true', VITE_GOOGLE_CLIENT_ID: 'test-client-id' },
    },
  }
})
