import { DEMO_PASSWORD } from '../../mocks/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import { ownerApi } from '../../callapi/ownerApi'

beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD); saveTokens(tokens)
})
describe('Owner deployed-contract features using local MSW only', () => {
  it('renders a resource error when local validation rejects a malformed deep link synchronously', async () => {
    const spy = vi.spyOn(ownerApi, 'vault').mockImplementation(() => { throw Object.assign(new Error('Invalid id'), { status: 404 }) })
    try {
      renderApp('/owner/assets/vaults/old-invalid-id')
      expect(await screen.findByRole('heading', { name: 'Không tìm thấy nội dung', exact: true })).toBeInTheDocument()
    } finally { spy.mockRestore() }
  })
  it('keeps allocation editing usable when contact metadata is missing but the summary is canonical', async () => {
    const data = ownerDb(), vault = data.vaults.find(v => v.ownerId === 6), asset = data.assets.find(a => a.vaultId === vault.id)
    data.allocations.push({ id: '14', vaultId: vault.id, assetId: asset.id, userId: 3, fullName: 'Email unavailable', email: null, points: 5000, percentage: 50, status: 'Active', version: 'version' })
    server.use(http.get('*/api/v1/vaults/:vaultId/beneficiaries', () => HttpResponse.json([{ beneficiaryId: 3, fullName: 'Email unavailable', email: 'synthetic@example.test', assetCount: 1, totalPercentage: 50 }])))
    const user = userEvent.setup(); renderApp('/owner/beneficiaries')
    await screen.findByText('Email unavailable', { exact: true })
    await user.click(screen.getByRole('button', { name: /Sửa tỷ lệ của Email unavailable/i }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cập nhật tỷ lệ', exact: true }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
  it('supports sourced Paused life state and explains first-settings confirmation', async () => {
    server.use(http.get('*/api/v1/owner/proof-of-life', () => HttpResponse.json({ status: 'Paused', intervalDays: 90, graceDays: 30, lastConfirmedAt: null, nextDueAt: null })))
    const user = userEvent.setup(); renderApp('/owner/proof-of-life')
    await screen.findByText('Tạm dừng theo dõi', { exact: true })
    expect(screen.getByRole('button', { name: 'Tôi vẫn đang hoạt động', exact: true })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Cấu hình chu kỳ', exact: true }))
    expect(within(await screen.findByRole('dialog')).getByText(/lưu cấu hình lần đầu cũng ghi nhận xác nhận hoạt động/i)).toBeInTheDocument()
  })
  it('resets access pagination when changing to a smaller vault', async () => {
    const first = ownerDb().vaults.find(v => v.ownerId === 6)
    const second = await ownerApi.createVault({ name: 'Smaller vault' })
    ownerDb().accessEvents = Array.from({ length: 21 }, (_, i) => ({ id: String(i + 1), vaultId: first.id, actorName: 'Synthetic ' + i, action: 'View', outcome: 'Success', occurredAt: '2026-12-02T00:00:00Z' }))
    const spy = vi.spyOn(ownerApi, 'accessLog'), user = userEvent.setup()
    try {
      renderApp('/owner/activity-log')
      await user.click(await screen.findByRole('button', { name: 'Truy cập kho của tôi', exact: true }))
      await user.click(await screen.findByRole('button', { name: 'Hoạt động tiếp theo', exact: true }))
      await screen.findByText('Trang 2 · 21 bản ghi', { exact: true })
      await user.selectOptions(screen.getByLabelText('Kho đang quản lý'), second.id)
      await waitFor(() => expect(spy.mock.calls.at(-1)).toEqual([second.id, { page: 1, pageSize: 20 }, expect.any(AbortSignal)]))
    } finally { spy.mockRestore() }
  })
  it('renders a confirmed /me 2FA status and enables supported account security mutations', async () => {
    server.use(http.get('*/api/v1/me', () => HttpResponse.json({ id: 6, roles: ['Owner'], fullName: 'Profile fixture', email: 'synthetic@example.test', twoFactorEnabled: true, twoFactorMethod: 'Totp' })))
    renderApp('/owner/security')
    expect((await screen.findAllByText('synthetic@example.test', { exact: true })).length).toBeGreaterThan(0)
    expect(await screen.findByText('Đã bật · Ứng dụng xác thực', { exact: true })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quản lý 2FA', exact: true })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Đổi mật khẩu', exact: true })).toBeEnabled()
  })
  it('keeps absent profile 2FA fields unknown rather than claiming disabled', async () => {
    server.use(http.get('*/api/v1/me', () => HttpResponse.json({ id: 6, roles: ['Owner'], email: 'synthetic@example.test' })))
    renderApp('/owner/security')
    await screen.findAllByText('synthetic@example.test', { exact: true })
    expect(await screen.findByText('Chưa nhận trạng thái xác thực', { exact: true })).toBeInTheDocument()
    expect(screen.queryByText('Chưa bật', { exact: true })).not.toBeInTheDocument()
  })
  it('shows profile failure and retries instead of falling back to a fake successful status', async () => {
    let calls = 0
    server.use(http.get('*/api/v1/me', () => ++calls === 2 ? HttpResponse.json({ detail: 'Temporary unavailable' }, { status: 503 }) : HttpResponse.json({ id: 6, roles: ['Owner'], email: 'synthetic@example.test', twoFactorEnabled: false })))
    const user = userEvent.setup(); renderApp('/owner/security')
    await screen.findByRole('heading', { name: 'Chưa thể tải dữ liệu', exact: true })
    await user.click(screen.getByRole('button', { name: 'Thử lại', exact: true }))
    expect(await screen.findByText('Chưa bật', { exact: true })).toBeInTheDocument()
  })
  it('saves versioned vault instructions without persisting the draft in browser storage', async () => {
    const user = userEvent.setup(); renderApp('/owner/executor')
    const button = await screen.findByRole('button', { name: 'Cập nhật hướng dẫn', exact: true })
    await waitFor(() => expect(button).toBeEnabled()); await user.click(button)
    const modal = await screen.findByRole('dialog')
    await user.type(within(modal).getByLabelText('Nội dung hướng dẫn'), 'Hướng dẫn tổng hợp giả lập')
    await user.click(within(modal).getByRole('button', { name: 'Lưu hướng dẫn', exact: true }))
    expect(await screen.findByText('Hướng dẫn tổng hợp giả lập', { exact: true })).toBeInTheDocument()
    expect(JSON.stringify({ ...localStorage })).not.toContain('Hướng dẫn tổng hợp giả lập')
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('Hướng dẫn tổng hợp giả lập')
  })
  it('filters access history using the confirmed inclusive UTC+7 date range', async () => {
    const vault = ownerDb().vaults.find(v => v.ownerId === 6)
    ownerDb().accessEvents = [
      { id: '17', vaultId: vault.id, actorName: 'Before range', resourceName: 'Metadata', action: 'View', outcome: 'Success', occurredAt: '2026-12-01T00:00:00Z' },
      { id: '18', vaultId: vault.id, actorName: 'Within range', resourceName: 'Metadata', action: 'View', outcome: 'Success', occurredAt: '2026-12-02T00:00:00Z' },
    ]
    const user = userEvent.setup(); renderApp('/owner/activity-log')
    await user.click(await screen.findByRole('button', { name: 'Truy cập kho của tôi', exact: true }))
    await screen.findByText('Before range', { exact: true })
    fireEvent.change(screen.getByLabelText('Từ ngày (UTC+7)'), { target: { value: '2026-12-02' } })
    fireEvent.change(screen.getByLabelText('Đến ngày (UTC+7)'), { target: { value: '2026-12-02' } })
    await user.click(screen.getByRole('button', { name: 'Áp dụng ngày', exact: true }))
    await waitFor(() => expect(screen.queryByText('Before range', { exact: true })).not.toBeInTheDocument())
    expect(await screen.findByText('Within range', { exact: true })).toBeInTheDocument()
  })
  it('rejects reversed access dates before sending a filter request', async () => {
    const user = userEvent.setup(); renderApp('/owner/activity-log')
    await user.click(await screen.findByRole('button', { name: 'Truy cập kho của tôi', exact: true }))
    await screen.findByText('Chưa có hoạt động được ghi nhận', { exact: true })
    fireEvent.change(screen.getByLabelText('Từ ngày (UTC+7)'), { target: { value: '2026-12-03' } })
    fireEvent.change(screen.getByLabelText('Đến ngày (UTC+7)'), { target: { value: '2026-12-01' } })
    await user.click(screen.getByRole('button', { name: 'Áp dụng ngày', exact: true }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ngày bắt đầu không được sau ngày kết thúc.')
  })
})
