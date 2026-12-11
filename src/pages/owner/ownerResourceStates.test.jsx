import { DEMO_PASSWORD } from '../../mocks/db'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../test/renderApp'
import { server } from '../../mocks/server'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'
import { ownerApi } from '../../callapi/ownerApi'

beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD)
  saveTokens(tokens)
})
afterEach(() => vi.restoreAllMocks())

describe('Owner dependent resource states', () => {
  it.each([-48, 48])('does not change server life state or open a case when the client clock shifts %i hours', async hours => {
    const life = await ownerApi.life()
    let openedCases = 0
    server.use(http.post('*/api/v1/owner/handover-cases', () => { openedCases += 1; return HttpResponse.json({}) }))
    const shifted = Date.now() + hours * 3600000
    vi.spyOn(Date, 'now').mockReturnValue(shifted)
    renderApp('/owner/proof-of-life')
    expect(await screen.findByText('Đang theo dõi', { exact: true })).toBeInTheDocument()
    expect((await ownerApi.life()).status).toBe(life.status)
    expect(openedCases).toBe(0)
    expect(screen.queryByText('Đã qua đời')).not.toBeInTheDocument()
  })
  it('waits for assets before showing the document upload or empty explanation', async () => {
    let release
    const pending = new Promise(resolve => { release = resolve })
    server.use(http.get('*/v1/vaults/:vaultId/assets', async () => {
      await pending
      return HttpResponse.json({ items: ownerDb().assets.slice(0, 2), totalCount: 2 })
    }))
    renderApp('/owner/assets?tab=documents')
    await screen.findByRole('heading', { name: 'Tài liệu pháp lý' })
    try {
      expect(screen.queryByText('Thêm tài sản trước khi quản lý tài liệu.')).not.toBeInTheDocument()
      expect(screen.getByLabelText('Đang tải dữ liệu')).toBeInTheDocument()
      expect(screen.queryByLabelText('Chọn tài liệu')).not.toBeInTheDocument()
    } finally { release() }
    expect(await screen.findByLabelText('Chọn tài liệu')).toBeInTheDocument()
  })

  it('retries a failed asset request before showing document controls', async () => {
    let calls = 0
    server.use(http.get('*/v1/vaults/:vaultId/assets', () => {
      calls += 1
      return calls === 1 ? HttpResponse.json({ message: 'Không tải được tài sản.' }, { status: 503 }) : HttpResponse.json({ items: ownerDb().assets.slice(0, 2), totalCount: 2 })
    }))
    const user = userEvent.setup(); renderApp('/owner/assets?tab=documents')
    expect(await screen.findByRole('heading', { name: 'Chưa thể tải dữ liệu' })).toBeInTheDocument()
    expect(screen.queryByText('Thêm tài sản trước khi quản lý tài liệu.')).not.toBeInTheDocument()
    const callsBeforeRetry = calls
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByLabelText('Chọn tài liệu')).toBeInTheDocument()
    expect(calls).toBeGreaterThan(callsBeforeRetry)
  })

  it('shows the add-asset explanation only after a successful empty response', async () => {
    ownerDb().assets = []
    renderApp('/owner/assets?tab=documents')
    expect(await screen.findByText('Thêm tài sản trước khi quản lý tài liệu.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Chọn tài liệu')).not.toBeInTheDocument()
  })

  it('resolves the access tab without a vault and keeps personal activity usable', async () => {
    ownerDb().vaults = []
    const user = userEvent.setup(); renderApp('/owner/activity-log')
    await user.click(await screen.findByRole('button', { name: 'Truy cập kho của tôi' }))
    expect(await screen.findByText('Tạo kho để theo dõi lịch sử truy cập.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Quản lý kho' })).toHaveAttribute('href', '/owner/assets/vaults')
    expect(screen.queryByLabelText('Đang tải dữ liệu')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hoạt động của tôi' }))
    await waitFor(() => expect(screen.getByText('Chưa có hoạt động được ghi nhận')).toBeInTheDocument())
  })

  it('explains the document requirement when no vault exists', async () => {
    ownerDb().vaults = []
    renderApp('/owner/assets?tab=documents')
    expect(await screen.findByText('Tạo kho trước khi quản lý tài liệu.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Đang tải dữ liệu')).not.toBeInTheDocument()
  })
  it('keeps an unknown life state read-only', async () => {
    server.use(http.get('*/api/v1/owner/proof-of-life', () => HttpResponse.json({ status: 'UnrecognizedState', intervalDays: 90, graceDays: 30 })))
    renderApp('/owner/proof-of-life')
    await screen.findByText('Trạng thái chưa được xác nhận')
    expect(screen.getByRole('button', { name: 'Xác nhận kết nối', exact: true })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cấu hình chu kỳ', exact: true })).toBeDisabled()
  })
})
