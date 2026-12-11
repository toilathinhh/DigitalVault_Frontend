import { DEMO_PASSWORD } from '../../mocks/db'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import App from '../../App'
import { AuthProvider } from '../../contexts/AuthContext'
import * as auth from '../../callapi/authApi'
import { ownerApi } from '../../callapi/ownerApi'
import { saveTokens } from '../../utils/tokenStorage'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { SESSION_EXPIRED_EVENT } from '../../callapi/axiosClient'

let navigate
function NavigationProbe() { const go = useNavigate(); useEffect(() => { navigate = go }, [go]); return null }
function mount(path) { return render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /><NavigationProbe /></AuthProvider></MemoryRouter>) }
const vaultId = '6', assetId = '6'
const originalCreate = URL.createObjectURL
beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD); saveTokens(tokens)
  const asset = ownerDb().assets.find(a => a.id === assetId)
  ownerDb().assets.push({ ...asset, id: '10', name: 'Second asset', version: crypto.randomUUID() })
})
afterEach(() => { vi.restoreAllMocks(); URL.createObjectURL = originalCreate })

it('closes a pending upload when history/query navigation changes its asset', async () => {
  const upload = vi.spyOn(ownerApi, 'upload'), user = userEvent.setup()
  mount(`/owner/assets?tab=documents&vaultId=${vaultId}&assetId=${assetId}`)
  await user.upload(await screen.findByLabelText('Chọn tài liệu'), new File(['test'], 'asset-A-only.txt', { type: 'text/plain' }))
  await screen.findByRole('dialog')
  await act(async () => navigate(`/owner/assets?tab=documents&vaultId=${vaultId}&assetId=10`))
  await waitFor(() => expect(screen.getByLabelText('Tài sản')).toHaveValue('10'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(upload).not.toHaveBeenCalled()
})

it('closes a removal confirmation instead of retargeting it after asset navigation', async () => {
  const remove = vi.spyOn(ownerApi, 'removeAsset'), user = userEvent.setup()
  mount(`/owner/assets/vaults/${vaultId}/assets/${assetId}`)
  const button = await screen.findByRole('button', { name: 'Gỡ hồ sơ tài sản', exact: true })
  await waitFor(() => expect(button).toBeEnabled()); await user.click(button)
  await screen.findByRole('dialog')
  await act(async () => navigate(`/owner/assets/vaults/${vaultId}/assets/10`))
  await screen.findByRole('heading', { name: 'Second asset', exact: true })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(remove).not.toHaveBeenCalled()
})

it.each(['navigation', 'logout', 'expiration'])('aborts a delayed download and never delivers its blob after %s', async mode => {
  ownerDb().documents.push({ id: '11', assetId, name: 'synthetic.txt', size: 4, documentType: 'Other', createdAt: new Date().toISOString() })
  let resolveDownload
  const download = vi.spyOn(ownerApi, 'download').mockImplementation(() => new Promise(resolve => { resolveDownload = resolve }))
  URL.createObjectURL = vi.fn(() => 'blob:synthetic')
  const user = userEvent.setup(); mount(`/owner/assets?tab=documents&assetId=${assetId}`)
  await user.click(await screen.findByRole('button', { name: 'Tải tài liệu', exact: true }))
  if (mode === 'navigation') await act(async () => navigate('/owner/security'))
  else if (mode === 'logout') await user.click(screen.getByRole('button', { name: 'Đăng xuất', exact: true }))
  else await act(async () => window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)))
  await act(async () => resolveDownload(new Blob(['test'])))
  expect(URL.createObjectURL).not.toHaveBeenCalled()
  expect(download.mock.calls[0][3].aborted).toBe(true)
})

it('shows a newly created vault as Active in context without an activation step', async () => {
  const created = await ownerApi.createVault({ name: 'Kho hoạt động ngay' })
  mount(`/owner/assets/vaults/${created.id}`)
  await screen.findByRole('heading', { name: 'Kho hoạt động ngay', exact: true })
  expect(screen.queryByRole('button', { name: 'Kích hoạt kho', exact: true })).not.toBeInTheDocument()
  const context = screen.getByLabelText('Kho đang quản lý').closest('.own-vault-context')
  expect(await within(context).findByText('Đang hoạt động', { exact: true })).toBeInTheDocument()
})

it('keeps an unknown asset state read-only even inside an editable vault', async () => {
  const record = ownerDb().assets.find(a => a.id === assetId)
  server.use(http.get(`*/api/v1/vaults/${vaultId}/assets/${assetId}`, () => HttpResponse.json({ ...record, id: Number(assetId), vaultId: Number(vaultId), status: 'FutureState' })))
  mount(`/owner/assets/vaults/${vaultId}/assets/${assetId}`)
  await screen.findByRole('heading', { name: 'Tài sản cá nhân mẫu', exact: true })
  await waitFor(() => expect(screen.getByLabelText('Kho đang quản lý')).toHaveValue(vaultId))
  expect(screen.getByRole('button', { name: 'Chỉnh sửa', exact: true })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Gỡ hồ sơ tài sản', exact: true })).toBeDisabled()
})

it('restores the previous category filter with browser Back', async () => {
  const user = userEvent.setup(); mount('/owner/assets')
  const select = await screen.findByRole('combobox', { name: 'Loại tài sản', exact: true })
  await user.selectOptions(select, 'Other'); await user.selectOptions(select, 'BankAccount')
  await act(async () => navigate(-1))
  expect(screen.getByRole('combobox', { name: 'Loại tài sản', exact: true })).toHaveValue('Other')
})

it('refetches authoritative life settings after a conflict without losing the draft', async () => {
  const life = vi.spyOn(ownerApi, 'life')
  server.use(http.put('*/api/v1/owner/proof-of-life/settings', () => HttpResponse.json({ message: 'Settings conflict' }, { status: 409 })))
  const user = userEvent.setup(); mount('/owner/proof-of-life')
  await screen.findByLabelText('Kho đang quản lý')
  const button = await screen.findByRole('button', { name: 'Cấu hình chu kỳ', exact: true })
  await waitFor(() => expect(button).toBeEnabled()); await user.click(button)
  const dialog = await screen.findByRole('dialog'), interval = within(dialog).getByLabelText('Chu kỳ kiểm tra (ngày)')
  await user.clear(interval); await user.type(interval, '60')
  const readsBeforeSubmit = life.mock.calls.length
  await user.click(within(dialog).getByRole('button', { name: 'Lưu cấu hình', exact: true }))
  await within(dialog).findByRole('alert')
  await waitFor(() => expect(life.mock.calls.length).toBeGreaterThan(readsBeforeSubmit))
  expect(interval).toHaveValue(60)
  expect(screen.queryByText('Đã cập nhật cấu hình. Lịch mới được lấy từ hệ thống.')).not.toBeInTheDocument()
})

it('keeps independent life settings open when a delayed vault list completes', async () => {
  let release
  const pending = new Promise(resolve => { release = resolve })
  server.use(http.get('*/api/v1/vaults', async () => { await pending; return HttpResponse.json({ items: ownerDb().vaults.filter(v => v.ownerId === 6), totalCount: 1 }) }))
  const user = userEvent.setup(); mount('/owner/proof-of-life')
  try {
    const button = await screen.findByRole('button', { name: 'Cấu hình chu kỳ', exact: true })
    await waitFor(() => expect(button).toBeEnabled()); await user.click(button)
    await screen.findByRole('dialog')
    await act(async () => release())
    await screen.findByLabelText('Kho đang quản lý')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  } finally { release() }
})

// Trước đây trang này chỉ là dòng giải thích "chưa có gói"; BE đã có API gói + VNPay nên giờ là trang thật (chi tiết: pages/payment/payment.test.jsx).
it('shows the real Plans page instead of a generic implementation placeholder', async () => {
  mount('/owner/plans')
  expect(await screen.findByRole('heading', { name: /^Gói hiện tại:/ })).toBeInTheDocument()
  expect(screen.getByRole('article', { name: 'Gói Tiêu chuẩn' })).toBeInTheDocument()
  expect(screen.queryByText('Trang này đang được hoàn thiện')).not.toBeInTheDocument()
})

it('renders scoped access actor and safe resource metadata instead of a fixed empty log', async () => {
  ownerDb().accessEvents = [
    { id: '15', vaultId, actorName: 'Người truy cập mẫu', entityName: 'Hồ sơ hưu trí mẫu', entityType: 'Asset', entityId: 6, action: 'Xem hồ sơ', outcome: 'Success', occurredAt: new Date().toISOString() },
    { id: '17', vaultId, actorName: 'Người truy cập thứ hai', entityName: '  ', resourceName: 'Tên không thuộc contract', entityType: 'Asset', entityId: 7, action: 'Xem hồ sơ', outcome: 'Success', occurredAt: new Date().toISOString() },
    { id: '16', vaultId: '99', actorName: 'Foreign actor', resourceName: 'Foreign resource', action: 'Download', outcome: 'Success', occurredAt: new Date().toISOString() },
  ]
  const user = userEvent.setup(); mount('/owner/activity-log')
  await screen.findByLabelText('Kho đang quản lý')
  await user.click(await screen.findByRole('button', { name: 'Truy cập kho của tôi', exact: true }))
  expect(await screen.findByText('Người truy cập mẫu', { exact: true })).toBeInTheDocument()
  expect(screen.getByText('Hồ sơ hưu trí mẫu', { exact: true })).toBeInTheDocument()
  expect(screen.getByRole('row', { name: /Người truy cập thứ hai/ })).toHaveTextContent('Chưa có thông tin')
  expect(screen.queryByText('Tên không thuộc contract')).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Nhật ký hoạt động', exact: true })).toHaveAttribute('tabindex', '0')
  expect(screen.queryByText('Foreign actor')).not.toBeInTheDocument()
})

it('enumerates the affected assets before confirming a whole-vault allocation', async () => {
  const user = userEvent.setup(); mount('/owner/beneficiaries')
  const add = await screen.findByRole('button', { name: 'Phân bổ tài sản', exact: true })
  await waitFor(() => expect(add).toBeEnabled()); await user.click(add)
  const modal = await screen.findByRole('dialog')
  await user.click(within(modal).getByRole('button', { name: 'Áp dụng cả kho', exact: true }))
  await user.type(within(modal).getByLabelText(/Email người thụ hưởng/i), 'beneficiary@example.com')
  await user.type(within(modal).getByLabelText(/Tỷ lệ phân bổ/i), '100')
  expect(within(modal).getByText('Tài sản bị ảnh hưởng (2)', { exact: true })).toBeInTheDocument()
  expect(within(modal).getByText('Tài sản cá nhân mẫu', { exact: true })).toBeInTheDocument()
  expect(within(modal).getByText('Second asset', { exact: true })).toBeInTheDocument()
})

it('wraps Tab and Shift+Tab inside an Owner dialog', async () => {
  const user = userEvent.setup(); mount('/owner/assets/vaults')
  await user.click(await screen.findByRole('button', { name: 'Tạo kho', exact: true }))
  const modal = await screen.findByRole('dialog')
  const first = within(modal).getByRole('button', { name: 'Đóng', exact: true })
  const last = within(modal).getByRole('button', { name: 'Tạo kho', exact: true })
  last.focus(); fireEvent.keyDown(last, { key: 'Tab' })
  expect(first).toHaveFocus()
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
  expect(last).toHaveFocus()
})

it('shows a retryable case metadata error while preserving the independent timeline', async () => {
  const sample = ownerDb().cases[0]
  ownerDb().cases = [{ ...sample, ownerId: 6, vaultId, vaultName: 'Hồ sơ thử lại' }]
  let reads = 0
  server.use(http.get('*/api/v1/owner/handover-cases', () => ++reads === 1 ? HttpResponse.json({ message: 'Case list unavailable' }, { status: 503 }) : HttpResponse.json({ items: ownerDb().cases, totalCount: 1 })))
  const user = userEvent.setup(); mount(`/owner/handovers/${sample.id}`)
  expect(await screen.findByRole('heading', { name: 'Chưa thể tải dữ liệu', exact: true })).toBeInTheDocument()
  expect(await screen.findByText('Mở hồ sơ chờ người thi hành', { exact: true })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Thử lại', exact: true }))
  expect(await screen.findByText('Hồ sơ thử lại', { exact: true })).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Chưa thể tải dữ liệu', exact: true })).not.toBeInTheDocument())
})
