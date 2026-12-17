import { beforeEach, expect, it } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../test/renderApp'
import { login } from '../../callapi/authApi'
import { DEMO_PASSWORD } from '../../mocks/db'
import { saveTokens } from '../../utils/tokenStorage'
import { ownerApi, ownerDemo } from '../../services/owner'
import { loadOwnerScenario } from '../../services/owner/scenarios'
import { getNotifications, getUnreadCount } from '../../callapi/notificationApi'
import { accountApi } from '../../callapi/accountApi'

beforeEach(async () => {
  saveTokens((await login('multi@example.com', DEMO_PASSWORD)).tokens)
  ownerDemo.reset()
})
async function click(user, name) { const b = await screen.findByRole('button', { name, exact: true }); await waitFor(() => expect(b).toBeEnabled()); await user.click(b) }

it('creates one DRAFT vault and renders its required activation checklist', async () => {
  const u = userEvent.setup(); renderApp('/owner/assets/vaults')
  await click(u, 'Tạo kho')
  const dialog = await screen.findByRole('dialog'); await u.type(within(dialog).getByLabelText('Tên kho'), 'Kho gia đình')
  await u.dblClick(within(dialog).getByRole('button', { name: 'Tạo kho', exact: true }))
  expect(await screen.findByRole('heading', { name: 'Kho gia đình', exact: true, level: 1 })).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: 'Kích hoạt kế hoạch' })).toBeDisabled()
  expect((await ownerApi.vaults()).items).toHaveLength(1)
  expect((await ownerApi.vaults()).items[0].status).toBe('DRAFT')
})

it('replaces allocation and public executor selection with email invitations, and keeps rejection history', async () => {
  await loadOwnerScenario(ownerApi, ownerDemo, 'pending')
  const u = userEvent.setup(); renderApp('/owner/beneficiaries')
  expect(await screen.findByRole('heading', { name: 'Người thụ hưởng', exact: true })).toBeInTheDocument()
  expect(screen.queryByLabelText(/Tỷ lệ/)).not.toBeInTheDocument()
  const v = (await ownerApi.vaults()).items[0], i = (await ownerApi.invitations(v.id)).items.find(i => i.kind === 'BENEFICIARY')
  await act(async () => { ownerDemo.respond(i.id, i.email, false) })
  await click(u, 'Mời lại')
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByLabelText('Email người thụ hưởng')).toHaveValue(i.email)
  await u.click(within(dialog).getByRole('button', { name: 'Gửi lời mời', exact: true }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await u.click(screen.getByRole('tab', { name: 'Lịch sử lời mời' }))
  expect(await screen.findByRole('cell', { name: 'Đã từ chối', exact: true })).toBeInTheDocument()
  await u.click(screen.getByRole('link', { name: 'Người thi hành', exact: true }))
  expect(await screen.findByRole('heading', { name: 'Trung tâm lời mời', exact: true })).toBeInTheDocument()
  expect(screen.queryByLabelText('Tìm người thi hành')).not.toBeInTheDocument()
})

it('shows the service deadline and grace status and checks in through the existing safety signal', async () => {
  await loadOwnerScenario(ownerApi, ownerDemo, 'grace')
  const u = userEvent.setup(); renderApp('/owner/proof-of-life')
  expect(await screen.findByText('GRACE_PERIOD', { exact: true })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Tín hiệu an toàn' })).toBeInTheDocument()
  expect(screen.getByText('Kết thúc ân hạn')).toBeInTheDocument()
  await click(u, 'Xác nhận kết nối'); await click(u, 'Gửi xác nhận')
  expect(await screen.findByText('Đã ghi nhận xác nhận hoạt động.')).toBeInTheDocument()
  expect((await ownerApi.life()).status).toBe('ACTIVE')
})

it('reports active after COMPLETED, displays a wrong OTP error, then freezes and requires manual handling', async () => {
  await loadOwnerScenario(ownerApi, ownerDemo, 'completed')
  const c = (await ownerApi.caseOptions()).items[0], u = userEvent.setup()
  renderApp(`/owner/handovers/${c.id}`)
  await click(u, 'Báo còn hoạt động')
  const dialog = await screen.findByRole('dialog')
  await u.click(within(dialog).getByRole('button', { name: 'Yêu cầu OTP', exact: true }))
  await within(dialog).findByText(/Mã mô phỏng đã sẵn sàng/)
  await u.type(within(dialog).getByLabelText('Mã OTP'), '000000')
  await u.click(within(dialog).getByRole('button', { name: 'Báo còn hoạt động', exact: true }))
  expect(await within(dialog).findByText(/OTP không đúng/)).toBeInTheDocument()
  await u.type(within(dialog).getByLabelText('Mã OTP'), '123456')
  await u.click(within(dialog).getByRole('button', { name: 'Báo còn hoạt động', exact: true }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect((await ownerApi.caseOptions()).items[0].status).toBe('ON_HOLD')
  await act(async () => { ownerDemo.verifyOwner(c.id, true) })
  expect((await ownerApi.vaults()).items[0].status).toBe('ON_HOLD')
})

it('locks asset editing and deletion during open cases', async () => {
  await loadOwnerScenario(ownerApi, ownerDemo, 'case')
  const v = (await ownerApi.vaults()).items[0], a = (await ownerApi.assets(v.id)).items[0]
  renderApp(`/owner/assets/vaults/${v.id}/assets/${a.id}`)
  expect(await screen.findByRole('button', { name: 'Chỉnh sửa', exact: true })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Gỡ hồ sơ tài sản' })).toBeDisabled()
})

it('keeps the entered asset draft and rejects a stale form without claiming success', async () => {
  await loadOwnerScenario(ownerApi, ownerDemo, 'active')
  const v = (await ownerApi.vaults()).items[0], a = (await ownerApi.assets(v.id)).items[0], u = userEvent.setup()
  renderApp(`/owner/assets/vaults/${v.id}/assets/${a.id}`)
  await click(u, 'Chỉnh sửa')
  const dialog = await screen.findByRole('dialog'), name = within(dialog).getByLabelText('Tên tài sản')
  await u.clear(name); await u.type(name, 'Bản nhập cần giữ')
  await act(async () => { ownerDemo.stale() })
  await u.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi', exact: true }))
  expect(await within(dialog).findByText(/Dữ liệu đã thay đổi/)).toBeInTheDocument()
  expect(name).toHaveValue('Bản nhập cần giữ')
  expect((await ownerApi.asset(v.id, a.id)).name).toBe(a.name)
})

it('keeps the verified email read-only and saves the name to the shared account', async () => {
  const u = userEvent.setup()
  const app = renderApp('/owner/account')
  const name = await screen.findByRole('textbox', { name: /Họ và tên/ })
  await waitFor(() => expect(name).toHaveValue('Đa Vai Trò'))
  const email = screen.getByLabelText('Email đăng nhập')
  expect(email).toHaveValue('multi@example.com')
  expect(email).toHaveAttribute('readonly')
  expect(email).toBeDisabled()
  await u.clear(name); await u.type(name, 'A')
  await click(u, 'Lưu thông tin hồ sơ')
  expect(await screen.findByText('Họ tên phải có ít nhất 2 ký tự.')).toBeInTheDocument()
  await u.clear(name); await u.type(name, 'Tên tài khoản chung')
  await click(u, 'Lưu thông tin hồ sơ')
  await waitFor(async () => expect(await accountApi.getProfile()).toMatchObject({ fullName: 'Tên tài khoản chung', email: 'multi@example.com' }))
  app.unmount()
  renderApp('/executor/account')
  await waitFor(() => expect(screen.getByRole('textbox', { name: /Họ và tên/ })).toHaveValue('Tên tài khoản chung'))
})

it('merges workflow notices into the same account inbox and read state used by Executor', async () => {
  const initial = (await getNotifications()).items
  await loadOwnerScenario(ownerApi, ownerDemo, 'pending')
  const inbox = (await getNotifications()).items
  expect(inbox.map(n => n.id)).toEqual(expect.arrayContaining(initial.map(n => n.id)))
  expect(inbox.some(n => n.title.includes('Đã tạo lời mời'))).toBe(true)
  const u = userEvent.setup(), app = renderApp('/owner/notifications')
  expect(await screen.findByRole('heading', { name: 'Thông báo', exact: true })).toBeInTheDocument()
  await click(u, 'Đánh dấu tất cả đã đọc')
  await waitFor(async () => expect((await getUnreadCount()).count).toBe(0))
  expect(screen.queryByText(/Nội dung giả lập để kiểm thử/)).not.toBeInTheDocument()
  expect(JSON.stringify(await getNotifications())).not.toContain('Nội dung giả lập để kiểm thử')
  app.unmount()
  renderApp('/executor/mailbox')
  expect(await screen.findByRole('tab', { name: 'Chưa đọc (0)', exact: true })).toBeInTheDocument()
  expect(await screen.findAllByText(/Đã tạo lời mời/)).toHaveLength(2)
})
