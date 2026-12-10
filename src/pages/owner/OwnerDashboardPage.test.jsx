import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../test/renderApp'
import { server } from '../../mocks/server'
import { DEMO_PASSWORD } from '../../mocks/db'
import { resetOwnerDb } from '../../mocks/ownerDb'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'

const vaultId = '6'
const dashboard = {
  vaultCount: 12, assetCount: 34, beneficiaryCount: 56, openHandoverCases: 7,
  allocation: { fully: 8, partially: 9, unallocated: 17 },
  executor: { vaultsWithExecutor: 2, vaultsWithoutExecutor: 10 },
  proofOfLife: { intervalDays: 90, graceDays: 30, lastConfirmedAt: '2026-12-01T00:00:00Z', nextDueAt: '2027-03-01T00:00:00Z', status: 'Warning' },
}
beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD)
  saveTokens(tokens)
})

describe('Owner dashboard from the canonical API contract', () => {
  it.each([{}, { ...dashboard, allocation: null }, { ...dashboard, executor: {} }])('shows a recoverable contract error for a malformed successful dashboard response', async payload => {
    server.use(http.get('*/api/v1/owner/dashboard', () => HttpResponse.json(payload)))
    renderApp('/owner/dashboard')
    expect(await screen.findByRole('heading', { name: 'Chưa thể tải dữ liệu' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeEnabled()
  })
  it('does not promise a nonexistent activation step on the empty executor screen', async () => {
    renderApp('/owner/executor')
    await screen.findByRole('heading', { name: 'Chưa có người thi hành' })
    expect(screen.queryByText(/Khi kích hoạt, hệ thống lựa chọn/)).not.toBeInTheDocument()
  })
  it('calls the dashboard endpoint and renders all supplied counts and proof-of-life fields', async () => {
    let requests = 0
    server.use(http.get('*/api/v1/owner/dashboard', () => { requests += 1; return HttpResponse.json(dashboard) }))
    renderApp('/owner/dashboard')
    await screen.findByRole('heading', { name: 'Tổng quan di sản', exact: true })
    await screen.findByText('34')
    for (const [label, value] of [['Kho lưu trữ', '12'], ['Tài sản', '34'], ['Người thụ hưởng', '56'], ['Hồ sơ bàn giao đang mở', '7'], ['Đã phân bổ đủ 100%', '8'], ['Đã phân bổ một phần', '9'], ['Chưa phân bổ', '17'], ['Kho có người thi hành', '2'], ['Kho chưa có người thi hành', '10']]) {
      expect(screen.getByText(label, { exact: true, selector: 'dt' }).nextElementSibling).toHaveTextContent(value)
    }
    expect(screen.getByText('90 ngày')).toBeInTheDocument()
    expect(screen.getByText('30 ngày')).toBeInTheDocument()
    expect(screen.getByText('Cảnh báo: cần xác nhận hoạt động')).toBeInTheDocument()
    expect(screen.getByText('07:00 1 thg 12, 2026')).toBeInTheDocument()
    expect(screen.getByText('07:00 1 thg 3, 2027')).toBeInTheDocument()
    expect(requests).toBe(1)
  })

  it('keeps a loading state until the request resolves and explains an empty owner portfolio', async () => {
    let release
    const pending = new Promise(resolve => { release = resolve })
    server.use(http.get('*/api/v1/owner/dashboard', async () => { await pending; return HttpResponse.json({ ...dashboard, vaultCount: 0, assetCount: 0, beneficiaryCount: 0, openHandoverCases: 0, allocation: { fully: 0, partially: 0, unallocated: 0 }, executor: { vaultsWithExecutor: 0, vaultsWithoutExecutor: 0 } }) }))
    renderApp('/owner/dashboard')
    try { expect(await screen.findByLabelText('Đang tải dữ liệu')).toBeInTheDocument(); expect(screen.queryByText('Bạn chưa có kho lưu trữ.')).not.toBeInTheDocument() }
    finally { release() }
    expect(await screen.findByText('Bạn chưa có kho lưu trữ.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tạo kho đầu tiên' })).toHaveAttribute('href', '/owner/assets/vaults')
  })

  it.each([403, 404, 409, 500])('shows a %i error and retries the dashboard without fabricating counts', async status => {
    let attempts = 0
    server.use(http.get('*/api/v1/owner/dashboard', () => ++attempts === 1 ? HttpResponse.json({ detail: 'Không tải được tổng quan.', code: 'TEST_FAILURE' }, { status }) : HttpResponse.json(dashboard)))
    const user = userEvent.setup(); renderApp('/owner/dashboard')
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được tổng quan.')
    expect(screen.queryByText('34')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thử lại', exact: true }))
    expect(await screen.findByText('34')).toBeInTheDocument()
    expect(attempts).toBe(2)
  })

  it('ignores a superseded pending response after a refresh', async () => {
    let release, requests = 0
    const pending = new Promise(resolve => { release = resolve })
    server.use(http.get('*/api/v1/owner/dashboard', async () => {
      if (++requests === 1) { await pending; return HttpResponse.json({ ...dashboard, assetCount: 111 }) }
      return HttpResponse.json({ ...dashboard, assetCount: 222 })
    }))
    const user = userEvent.setup(); renderApp('/owner/dashboard')
    await screen.findByRole('heading', { name: 'Tổng quan di sản', exact: true })
    await waitFor(() => expect(requests).toBe(1))
    try { await user.click(screen.getByRole('button', { name: 'Làm mới tổng quan' })); expect(await screen.findByText('222')).toBeInTheDocument() }
    finally { await act(async () => release()) }
    expect(screen.queryByText('111')).not.toBeInTheDocument()
  })
})

it('displays canonical readiness as advisory and leaves editing available when a check fails', async () => {
  server.use(http.get('*/api/v1/vaults/:id/readiness', () => HttpResponse.json({ vaultId, isReady: false, items: [
    { code: 'HAS_ASSETS', passed: true, message: 'Asset found.' },
    { code: 'ASSETS_FULLY_ALLOCATED', passed: false, message: 'Allocation missing.' },
    { code: 'BENEFICIARIES_ACTIVE', passed: true, message: 'Accounts active.' },
    { code: 'HAS_EXECUTOR', passed: false, message: 'No executor.' },
  ] })))
  renderApp(`/owner/assets/vaults/${vaultId}`)
  expect(await screen.findByText('Có tài sản trong kho')).toBeInTheDocument()
  expect(screen.getByText('Mỗi tài sản được phân bổ đủ 100%')).toBeInTheDocument()
  expect(screen.getByText('Người thụ hưởng có tài khoản hoạt động')).toBeInTheDocument()
  expect(screen.getByText('Có người thi hành')).toBeInTheDocument()
  expect(screen.getByText(/Danh sách này chỉ để tham khảo/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Kích hoạt kho', exact: true })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Sửa thông tin kho', exact: true })).toBeEnabled()
})

it.each(['Active', 'Warning', 'Triggered', 'Paused'])('renders the %s POL contract without inventing a response deadline', async status => {
  server.use(http.get('*/api/v1/owner/proof-of-life', () => HttpResponse.json({ ...dashboard.proofOfLife, status })))
  renderApp('/owner/proof-of-life')
  await screen.findByText('90 ngày')
  expect(screen.getByRole('button', { name: 'Tôi vẫn đang hoạt động', exact: true })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Cấu hình chu kỳ', exact: true })).toBeEnabled()
  expect(screen.queryByText('Hạn phản hồi', { exact: true })).not.toBeInTheDocument()
  expect(screen.getByText(/Hệ thống chưa cung cấp thời hạn phản hồi chính thức/)).toBeInTheDocument()
})
