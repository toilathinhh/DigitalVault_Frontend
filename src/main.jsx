import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import 'bootstrap/dist/css/bootstrap.min.css'
import './index.css'
import App from './App'
import { AuthProvider } from './contexts/AuthContext'
import SeasonalEffectProvider from './contexts/SeasonalEffectProvider'
import { USE_MOCK } from './utils/env'
import './styles/royal.css'

async function enableMocking() {
  if (!USE_MOCK) return
  try {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledRequest: 'bypass', quiet: true })
  } catch (err) {
    // Không để trắng trang: vẫn hiển thị giao diện, các lệnh gọi API sẽ báo lỗi kết nối.
    console.error('[mock] Không bật được dữ liệu mô phỏng (MSW):', err)
  }
}

enableMocking().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <SeasonalEffectProvider><App /></SeasonalEffectProvider>
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  )
})
