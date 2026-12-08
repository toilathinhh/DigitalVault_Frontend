import { render } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '../contexts/AuthContext'
import SeasonalEffectProvider from '../contexts/SeasonalEffectProvider'

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname}</div>
}

/** Render toàn bộ App tại một đường dẫn, kèm thẻ hiển thị pathname hiện tại để kiểm tra điều hướng. */
export function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <SeasonalEffectProvider><App /></SeasonalEffectProvider>
        <LocationProbe />
      </AuthProvider>
    </MemoryRouter>,
  )
}
