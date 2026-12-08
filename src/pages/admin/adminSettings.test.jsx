import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { renderAdmin } from '../../test/adminSession'
import { adminWorkflowDb } from '../../mocks/adminWorkflowDb'

const open = async (user, tab) => user.click(await screen.findByRole('tab', { name: tab }))
describe('Admin system settings', () => {
  it('loads four groups and saves only one scalar key', async () => {
    const user = userEvent.setup(), original = structuredClone(adminWorkflowDb().settings)
    renderAdmin('/admin/settings')
    const input = await screen.findByLabelText('Thời gian chờ sau phê duyệt (giờ)')
    await user.clear(input); await user.type(input, '72')
    await user.click(screen.getByRole('button', { name: 'Lưu handover.coolingOffHours' }))
    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận lưu cấu hình' })
    await user.dblClick(within(dialog).getByRole('button', { name: 'Xác nhận lưu' }))
    expect(await screen.findByText('Đã lưu cấu hình.')).toBeInTheDocument()
    expect(adminWorkflowDb().settings.find(s => s.key === original[0].key).value).toBe('72')
    expect(adminWorkflowDb().settings.slice(1)).toEqual(original.slice(1))
  })

  it.each([['Mã hóa', 'Chu kỳ xoay khóa (ngày)', '45', 'encryption', 'keyRotationDays'], ['Sao lưu', 'Thời gian lưu bản sao (ngày)', '60', 'backup', 'retentionDays'], ['Điểm danh sự sống', 'Thời gian chờ sau phê duyệt pháp lý (giờ)', '0', 'life', 'coolingOffHours']])('loads and updates typed %s policy', async (tab, label, value, group, field) => {
    const user = userEvent.setup()
    renderAdmin('/admin/settings')
    await open(user, tab)
    const input = await screen.findByLabelText(label)
    await user.clear(input); await user.type(input, value)
    await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }))
    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận lưu cấu hình' })
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận lưu' }))
    expect(await screen.findByText('Đã lưu cấu hình.')).toBeInTheDocument()
    expect(adminWorkflowDb().policies[group][field]).toBe(Number(value))
    if (group === 'backup') expect(adminWorkflowDb().policies.backup.lastRecordedBackupAt).toBeNull()
    expect(screen.queryByText(/Đã xoay khóa|Đã chạy sao lưu/)).not.toBeInTheDocument()
  })

  it('tracks unsaved values and confirms discard without a PUT', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/settings')
    await open(user, 'Mã hóa')
    const input = await screen.findByLabelText('Chu kỳ xoay khóa (ngày)')
    await user.clear(input); await user.type(input, '45')
    expect(await screen.findByText('Có thay đổi chưa lưu.')).toBeInTheDocument()
    await open(user, 'Sao lưu')
    const dialog = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })
    await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục chỉnh sửa' }))
    expect(input).toHaveValue(45)
    await user.click(screen.getByRole('button', { name: 'Hủy thay đổi' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })).getByRole('button', { name: 'Bỏ thay đổi' }))
    expect(await screen.findByLabelText('Chu kỳ xoay khóa (ngày)')).toHaveValue(90)
    expect(adminWorkflowDb().policies.encryption.keyRotationDays).toBe(90)
  })

  it('validates boundaries and does not coerce missing data into defaults', async () => {
    server.use(http.get('*/api/v1/admin/settings/encryption', () => HttpResponse.json({ activeKekVersion: null, keyRotationDays: 90, enforceAtRestEncryption: true })))
    const user = userEvent.setup()
    renderAdmin('/admin/settings')
    await open(user, 'Mã hóa')
    expect(await screen.findByText(/Dữ liệu cấu hình chưa đầy đủ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu cấu hình' })).toBeDisabled()
  })

  it('renders unknown keys read-only and policy keys link to typed editor', async () => {
    adminWorkflowDb().settings.push({ key: 'future.policy', value: 'server value', updatedAt: null })
    const user = userEvent.setup()
    renderAdmin('/admin/settings')
    expect(await screen.findByText('future.policy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lưu future.policy' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Chỉnh sửa encryption.policy' }))
    expect(await screen.findByLabelText('Chu kỳ xoay khóa (ngày)')).toHaveValue(90)
  })

  it('retains draft on backend validation failure', async () => {
    server.use(http.put('*/api/v1/admin/settings/encryption', () => HttpResponse.json({ code: 'VALIDATION_FAILED', errors: { value: ['Cấu hình không hợp lệ.'] } }, { status: 400 })))
    const user = userEvent.setup()
    renderAdmin('/admin/settings'); await open(user, 'Mã hóa')
    const input = await screen.findByLabelText('Chu kỳ xoay khóa (ngày)')
    await user.clear(input); await user.type(input, '45'); await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Xác nhận lưu cấu hình' })).getByRole('button', { name: 'Xác nhận lưu' }))
    expect(await screen.findByText('Cấu hình không hợp lệ.')).toBeInTheDocument()
    expect(input).toHaveValue(45)
  })

  it('locks repeat saves after timeout until current values are checked', async () => {
    server.use(http.put('*/api/v1/admin/settings/encryption', () => HttpResponse.error()))
    const user = userEvent.setup()
    renderAdmin('/admin/settings'); await open(user, 'Mã hóa')
    const input = await screen.findByLabelText('Chu kỳ xoay khóa (ngày)')
    await user.clear(input); await user.type(input, '45'); await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Xác nhận lưu cấu hình' })).getByRole('button', { name: 'Xác nhận lưu' }))
    expect(await screen.findByText(/Chưa xác định kết quả/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu cấu hình' })).toBeDisabled()
  })

  it('preserves another scalar draft when saving one key', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/settings')
    const first = await screen.findByLabelText('Thời gian chờ sau phê duyệt (giờ)')
    const second = screen.getByLabelText('Hạn Executor tiếp nhận (ngày)')
    await user.clear(first); await user.type(first, '72')
    await user.clear(second); await user.type(second, '12')
    await user.click(screen.getByRole('button', { name: 'Lưu handover.coolingOffHours' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Xác nhận lưu cấu hình' })).getByRole('button', { name: 'Xác nhận lưu' }))
    await screen.findByText('Đã lưu cấu hình.')
    expect(screen.getByLabelText('Hạn Executor tiếp nhận (ngày)')).toHaveValue(12)
    expect(screen.getByText('Có thay đổi chưa lưu.')).toBeInTheDocument()
    expect(adminWorkflowDb().settings[1].value).toBe('7')
  })

  it.each([504, 'empty'])('does not acknowledge ambiguous %s save results or permit blind retry', async status => {
    server.use(http.put('*/api/v1/admin/settings/encryption', () => status === 'empty' ? new HttpResponse(null, { status: 200 }) : HttpResponse.json({ detail: 'Gateway timeout' }, { status })))
    const user = userEvent.setup()
    renderAdmin('/admin/settings'); await open(user, 'Mã hóa')
    const input = await screen.findByLabelText('Chu kỳ xoay khóa (ngày)')
    await user.clear(input); await user.type(input, '45'); await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Xác nhận lưu cấu hình' })).getByRole('button', { name: 'Xác nhận lưu' }))
    expect(await screen.findByRole('button', { name: 'Kiểm tra giá trị hiện tại' })).toBeInTheDocument()
    expect(screen.queryByText('Đã lưu cấu hình.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu cấu hình' })).toBeDisabled()
  })

  it('blocks backup saves when server omits the read-only timestamp', async () => {
    server.use(http.get('*/api/v1/admin/settings/backup', () => HttpResponse.json({ enabled: true, schedule: 'server schedule', retentionDays: 30, destinationRegion: 'server region' })))
    const user = userEvent.setup()
    renderAdmin('/admin/settings'); await open(user, 'Sao lưu')
    expect(await screen.findByText(/Dữ liệu cấu hình chưa đầy đủ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu cấu hình' })).toBeDisabled()
  })

  it('explains invalid input while save is disabled and offers reload for incomplete data', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/settings'); await open(user, 'Mã hóa')
    const input = await screen.findByLabelText('Chu kỳ xoay khóa (ngày)')
    await user.clear(input); await user.type(input, '3651')
    expect(screen.getByText('Giá trị từ 1 đến 3650 ngày.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu cấu hình' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Tải lại cấu hình' })).toBeInTheDocument()
  })
})
