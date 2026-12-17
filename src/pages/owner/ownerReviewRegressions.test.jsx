import { StrictMode, useEffect } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { File as NodeFile } from 'node:buffer'
import { expect, it, vi } from 'vitest'
import App from '../../App'
import { AuthProvider } from '../../contexts/AuthContext'
import SeasonalEffectProvider from '../../contexts/SeasonalEffectProvider'
import { SESSION_EXPIRED_EVENT } from '../../callapi/axiosClient'
import { api, demo, OwnerError, prepareOwner } from '../../test/ownerLecturer'

let navigate
function Navigation() {
  const go = useNavigate()
  useEffect(() => { navigate = go }, [go])
  return null
}
function mount(path) {
  return render(<StrictMode><MemoryRouter initialEntries={[path]}>
    <AuthProvider><SeasonalEffectProvider><App /><Navigation /></SeasonalEffectProvider></AuthProvider>
  </MemoryRouter></StrictMode>)
}
const assetPath = (vault, asset) => `/owner/assets/vaults/${vault.id}/assets/${asset.id}`
const documentsPath = asset => `/owner/assets?tab=documents&assetId=${asset.id}`
const button = name => screen.findByRole('button', { name, exact: true })
async function click(user, name) {
  const control = await button(name)
  await waitFor(() => expect(control).toBeEnabled())
  await user.click(control)
}
const changeRoute = path => act(async () => navigate(path))
function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}
async function addAsset(v, name = 'Tài sản thứ hai') {
  return api.createAsset(v.id, { name, category: 'Document', handoverInstructions: 'Hướng dẫn mẫu', vaultVersion: (await api.vault(v.id)).version })
}

it('preselects the asset from its detail link and disables reinvites after deletion', async () => {
  const { v, a } = await prepareOwner('pending'), second = await addAsset(v), user = userEvent.setup()
  const current = (await api.invitations(v.id)).items.find(item => item.assetId === a.id)
  await api.removeAsset(v.id, a.id, a.version)
  const third = await addAsset(v, 'Tài sản thứ ba')
  mount(assetPath(v, third))
  await user.click(await screen.findByRole('link', { name: 'Quản lý lời mời →' }))
  await click(user, 'Mời người thụ hưởng')
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByRole('combobox')).toHaveValue(third.id)
  expect(within(dialog).getByRole('option', { name: second.name })).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Hủy', exact: true }))
  await user.click(screen.getByRole('tab', { name: 'Lịch sử lời mời' }))
  const row = (await screen.findByRole('cell', { name: current.email })).closest('tr')
  expect(within(row).getByText('Tài sản đã gỡ')).toBeInTheDocument()
  expect(within(row).getByRole('button', { name: 'Mời lại' })).toBeDisabled()
})

it('clears an unsubmitted upload and asset removal confirmation on history navigation', async () => {
  const { v, a } = await prepareOwner('draft'), second = await addAsset(v), user = userEvent.setup()
  const upload = vi.spyOn(api, 'upload'), remove = vi.spyOn(api, 'removeAsset')
  mount(documentsPath(second))
  await changeRoute(documentsPath(a))
  await user.upload(await screen.findByLabelText('Chọn tài liệu'), new File(['%PDF-1.4'], 'one.pdf', { type: 'application/pdf' }))
  await screen.findByRole('dialog')
  await changeRoute(-1)
  await waitFor(() => expect(screen.getByLabelText('Tài sản')).toHaveValue(second.id))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(upload).not.toHaveBeenCalled()
  await changeRoute(assetPath(v, second))
  await changeRoute(assetPath(v, a))
  await click(user, 'Gỡ hồ sơ tài sản')
  await changeRoute(-1)
  expect(await screen.findByRole('heading', { name: second.name, exact: true })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(remove).not.toHaveBeenCalled()
})

it.each(['navigation', 'logout', 'expiration'])('aborts delayed downloads and does not deliver bytes after %s', async mode => {
  const { v, a } = await prepareOwner('draft'), user = userEvent.setup()
  await api.upload(v.id, a.id, new NodeFile(['%PDF-1.4'], 'one.pdf', { type: 'application/pdf' }), 'Other', { version: v.version })
  const pending = deferred(), download = vi.spyOn(api, 'download').mockReturnValue(pending.promise)
  const createUrl = vi.fn()
  const original = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createUrl })
  try {
    mount(documentsPath(a))
    await click(user, 'Tải tài liệu')
    if (mode === 'navigation') await changeRoute('/owner/security')
    else if (mode === 'logout') await click(user, 'Đăng xuất')
    else await act(async () => window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)))
    await act(async () => { pending.resolve(new Blob(['file'])) })
    expect(download.mock.calls[0][3].aborted).toBe(true)
    expect(createUrl).not.toHaveBeenCalled()
  } finally {
    if (original) Object.defineProperty(URL, 'createObjectURL', original)
    else delete URL.createObjectURL
  }
})

it('wraps focus inside the dialog in both directions', async () => {
  await prepareOwner('empty'); const user = userEvent.setup()
  mount('/owner/assets/vaults')
  await click(user, 'Tạo kho')
  const modal = within(await screen.findByRole('dialog'))
  const first = modal.getByRole('button', { name: 'Đóng', exact: true }), last = modal.getByRole('button', { name: 'Tạo kho', exact: true })
  last.focus(); fireEvent.keyDown(last, { key: 'Tab' }); expect(first).toHaveFocus()
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true }); expect(last).toHaveFocus()
})

it('retains the category filter through browser Back', async () => {
  await prepareOwner('draft'); const user = userEvent.setup()
  mount('/owner/assets')
  await screen.findByRole('option', { name: 'Tài liệu số' })
  const select = screen.getByRole('combobox', { name: 'Loại tài sản' })
  await user.selectOptions(select, 'Document'); await user.selectOptions(select, 'BankAccount')
  await changeRoute(-1)
  expect(select).toHaveValue('Document')
})

it('keeps an unknown asset state read-only in an editable vault', async () => {
  const { v, a } = await prepareOwner('draft')
  vi.spyOn(api, 'asset').mockResolvedValue({ ...a, status: 'FUTURE_STATE' })
  mount(assetPath(v, a))
  expect(await button('Chỉnh sửa')).toBeDisabled()
  expect(await button('Gỡ hồ sơ tài sản')).toBeDisabled()
  expect(await button('Thay thông tin bí mật')).toBeDisabled()
})

it('keeps the open policy form when the independent vault list finishes loading', async () => {
  await prepareOwner('active')
  const list = await api.vaults(), delayed = deferred(), user = userEvent.setup()
  vi.spyOn(api, 'vaults').mockReturnValue(delayed.promise)
  mount('/owner/proof-of-life')
  await click(user, 'Cấu hình chu kỳ')
  const dialog = await screen.findByRole('dialog')
  await act(async () => { delayed.resolve(list) })
  expect(await screen.findByLabelText('Kho đang quản lý')).toBeInTheDocument()
  expect(screen.getByRole('dialog')).toBe(dialog)
})

it('retains the independent timeline during a case metadata failure and retries metadata', async () => {
  const { c } = await prepareOwner('case'), user = userEvent.setup(), original = api.caseOptions
  const read = vi.spyOn(api, 'caseOptions').mockRejectedValue(new OwnerError('TEST', 'Không tải được hồ sơ.', 503))
  mount(`/owner/handovers/${c.id}`)
  expect(await screen.findByText('Không tải được hồ sơ.')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Lịch sử trạng thái' })).toBeInTheDocument()
  read.mockImplementation(original)
  await click(user, 'Thử lại')
  await waitFor(async () => expect(await button('Báo còn hoạt động')).toBeEnabled())
})

async function fillWizard(user) {
  await click(user, 'Tiếp tục')
  await user.type(screen.getByLabelText('Tên tài sản'), 'Hồ sơ kiểm tra')
  await user.type(screen.getByLabelText('Hướng dẫn bàn giao (bắt buộc)'), 'Hướng dẫn kiểm tra')
  await click(user, 'Tiếp tục')
}

it('retries an atomic wizard save with edited metadata and guards a double click', async () => {
  const { v } = await prepareOwner('draft'), user = userEvent.setup(), original = api.createAsset
  const save = vi.spyOn(api, 'createAsset').mockRejectedValueOnce(new OwnerError('OWNER_FILE_TYPE', 'Tài liệu sai định dạng.')).mockImplementation(async (...args) => {
    await new Promise(resolve => setTimeout(resolve, 70))
    return original(...args)
  })
  mount(`/owner/assets/vaults/${v.id}/assets/new`)
  await fillWizard(user)
  await click(user, 'Lưu hồ sơ')
  expect(await screen.findByRole('alert')).toHaveTextContent('Tài liệu sai định dạng.')
  expect((await api.assets(v.id)).items).toHaveLength(1)
  await click(user, 'Quay lại')
  const name = screen.getByLabelText('Tên tài sản')
  await user.clear(name); await user.type(name, 'Sửa trước khi thử lại')
  await click(user, 'Tiếp tục')
  await user.dblClick(await button('Lưu hồ sơ'))
  expect(await screen.findByRole('heading', { name: 'Sửa trước khi thử lại', exact: true })).toBeInTheDocument()
  expect(save).toHaveBeenCalledTimes(2)
  expect((await api.assets(v.id)).items).toHaveLength(2)
})

it('aborts a pending wizard save on navigation and ignores a late success', async () => {
  const { v } = await prepareOwner('draft'), user = userEvent.setup(), delayed = deferred()
  const save = vi.spyOn(api, 'createAsset').mockReturnValueOnce(delayed.promise)
  mount(`/owner/assets/vaults/${v.id}/assets/new`)
  await fillWizard(user)
  await click(user, 'Lưu hồ sơ')
  await changeRoute('/owner/security')
  expect(save.mock.calls[0][2].signal.aborted).toBe(true)
  await act(async () => { delayed.resolve({ id: 'late' }) })
  expect(screen.getByRole('heading', { name: 'Cài đặt bảo mật' })).toBeInTheDocument()
  expect((await api.assets(v.id)).items).toHaveLength(1)
})

it('refreshes stale check-in policy settings without overwriting the draft', async () => {
  await prepareOwner('active'); const user = userEvent.setup(), life = vi.spyOn(api, 'life')
  mount('/owner/proof-of-life')
  await click(user, 'Cấu hình chu kỳ')
  const dialog = within(await screen.findByRole('dialog')), interval = dialog.getByLabelText('Chu kỳ kiểm tra (ngày)')
  await user.clear(interval); await user.type(interval, '60')
  await act(async () => demo.stale())
  const calls = life.mock.calls.length
  await user.click(dialog.getByRole('button', { name: 'Lưu cấu hình' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent('Dữ liệu đã thay đổi')
  await waitFor(() => expect(life.mock.calls.length).toBeGreaterThan(calls))
  expect(interval).toHaveValue(60)
})

it('paginates cases and audit entries beyond twenty items', async () => {
  await prepareOwner('draft'); const user = userEvent.setup()
  const items = Array.from({ length: 21 }, (_, index) => ({ id: String(index), vaultName: `Kho ${index}`, status: 'COMPLETED', actionCode: `EVENT_${index}`, resourceName: `Tài nguyên ${index}` }))
  const paginate = ({ page, pageSize }) => Promise.resolve({ items: items.slice((page - 1) * pageSize, page * pageSize), totalCount: items.length })
  vi.spyOn(api, 'cases').mockImplementation(paginate)
  vi.spyOn(api, 'activity').mockImplementation(paginate)
  mount('/owner/handovers')
  await click(user, 'Hồ sơ tiếp theo')
  expect(await screen.findByText('Kho 20')).toBeInTheDocument()
  expect(screen.queryByText('Kho 0')).not.toBeInTheDocument()
  await changeRoute('/owner/activity-log')
  await click(user, 'Hoạt động tiếp theo')
  expect(await screen.findByText('Tài nguyên 20')).toBeInTheDocument()
  expect(screen.queryByText('Tài nguyên 0')).not.toBeInTheDocument()
  expect(screen.queryByText(/EVENT_\d+/)).not.toBeInTheDocument()
})

it('audits exactly one secret read per explicit open in root StrictMode', async () => {
  const { v, a } = await prepareOwner('draft'), user = userEvent.setup()
  const read = vi.spyOn(api, 'secret')
  mount(assetPath(v, a))
  for (let count = 1; count <= 2; count++) {
    await click(user, 'Xem thông tin bí mật')
    await screen.findByLabelText('Giá trị Nội dung mật giả lập')
    expect(read).toHaveBeenCalledTimes(count)
    expect((await api.activity()).items.filter(event => event.action === 'READ_SECRET')).toHaveLength(count)
    await click(user, 'Đóng thông tin bí mật')
  }
})

it('preserves a conflicting secret draft and does not retry it automatically', async () => {
  const { v, a } = await prepareOwner('active'), user = userEvent.setup()
  const write = vi.spyOn(api, 'updateAsset')
  mount(assetPath(v, a))
  await click(user, 'Thay thông tin bí mật')
  const dialog = within(await screen.findByRole('dialog')), field = dialog.getByLabelText('Nội dung mật giả lập')
  await user.type(field, 'Bản nhập cần giữ')
  await act(async () => demo.stale())
  await user.click(dialog.getByRole('button', { name: 'Lưu thông tin bí mật' }))
  expect(await dialog.findByRole('alert')).toBeInTheDocument()
  expect(field).toHaveValue('Bản nhập cần giữ')
  expect(write).toHaveBeenCalledTimes(1)
})

it('cancels a delayed OTP response on close and ignores it when reopened', async () => {
  const { c } = await prepareOwner('case'), user = userEvent.setup(), delayed = deferred()
  const request = vi.spyOn(api, 'requestHaltOtp').mockReturnValueOnce(delayed.promise)
  mount(`/owner/handovers/${c.id}`)
  await click(user, 'Báo còn hoạt động')
  await click(user, 'Yêu cầu OTP')
  await click(user, 'Hủy')
  expect(request.mock.calls[0][0].signal.aborted).toBe(true)
  await click(user, 'Báo còn hoạt động')
  await act(async () => { delayed.resolve({ expiresAt: new Date().toISOString() }) })
  expect(screen.queryByText(/Mã mô phỏng đã sẵn sàng/)).not.toBeInTheDocument()
})

it('uses inclusive UTC+7 access dates and rejects reversed dates before querying', async () => {
  const { v, a } = await prepareOwner('draft'), user = userEvent.setup()
  const clock = new Date(demo.now())
  const nextDay = new Date(clock.getTime() + 86400000)
  const localDate = value => new Date(value.getTime() + 7 * 3600000).toISOString().slice(0, 10)
  await api.secret(v.id, a.id)
  demo.advance(86400000)
  await api.secret(v.id, a.id)
  const read = vi.spyOn(api, 'accessLog')
  mount('/owner/activity-log')
  await click(user, 'Truy cập kho của tôi')
  expect(await screen.findAllByText('Xem nội dung mật của tài sản')).toHaveLength(2)
  fireEvent.change(screen.getByLabelText('Từ ngày (UTC+7)'), { target: { value: localDate(nextDay) } })
  fireEvent.change(screen.getByLabelText('Đến ngày (UTC+7)'), { target: { value: localDate(clock) } })
  const calls = read.mock.calls.length
  await click(user, 'Áp dụng ngày')
  expect(await screen.findByText('Ngày bắt đầu không được sau ngày kết thúc.')).toBeInTheDocument()
  expect(read).toHaveBeenCalledTimes(calls)
  fireEvent.change(screen.getByLabelText('Từ ngày (UTC+7)'), { target: { value: localDate(clock) } })
  await click(user, 'Áp dụng ngày')
  await waitFor(() => expect(screen.getAllByText('Xem nội dung mật của tài sản')).toHaveLength(1))
  expect(read).toHaveBeenLastCalledWith(v.id, expect.objectContaining({ from: localDate(clock) + 'T00:00:00+07:00' }), expect.any(AbortSignal))
})
