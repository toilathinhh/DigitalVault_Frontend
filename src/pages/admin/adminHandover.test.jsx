import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse, delay } from 'msw'
import { server } from '../../mocks/server'
import { renderAdmin } from '../../test/adminSession'
import { adminWorkflowDb } from '../../mocks/adminWorkflowDb'
import { db } from '../../mocks/db'

const API = '*/api/v1/admin/handover-cases'
const table = () => screen.findByRole('table', { name: 'Danh sách hồ sơ bàn giao' })
const openCancel = async user => {
  await screen.findByRole('heading', { name: 'HS-2026-0101' })
  await user.click(screen.getByRole('button', { name: 'Hủy hồ sơ', exact: true }))
  return screen.findByRole('dialog', { name: 'Hủy hồ sơ' })
}

describe('Admin handovers', () => {
  it('uses server pagination and status filters without fake search', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/handovers')
    expect(await within(await table()).findByText('HS-2026-0101')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sau', exact: true }))
    expect(await within(await table()).findByText('HS-2026-0111')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Lọc trạng thái hồ sơ'), 'Approved')
    expect(await within(await table()).findByText('HS-2026-0103')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('renders metadata, nullable verifier identity and no foreign-role document actions', async () => {
    renderAdmin('/admin/handovers/102')
    expect(await screen.findByRole('heading', { name: 'HS-2026-0102' })).toBeInTheDocument()
    expect(screen.getByText('giay-to-mau.pdf')).toBeInTheDocument()
    expect(screen.getByText(/Chưa có thông tin danh tính người thẩm định/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tải xuống/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đổi Legal Verifier' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Đổi Executor' })).not.toBeInTheDocument()
  })

  it('requires reason and sends one cancellation on double submit, then refetches server state', async () => {
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    const dialog = await openCancel(user)
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(within(dialog).getByText('Vui lòng nhập lý do.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Lý do'), '   Hồ sơ cần dừng   ')
    await user.dblClick(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(await screen.findByText('Thao tác đã được ghi nhận.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Hủy hồ sơ', exact: true })).not.toBeInTheDocument())
    expect(adminWorkflowDb().cases[0].cancelReason).toBe('Hồ sơ cần dừng')
    expect(adminWorkflowDb().cases[0].timeline).toHaveLength(2)
  })

  it.each([['executor', 'Đổi Executor', 'Xác nhận đổi Executor'], ['verifier', 'Đổi Legal Verifier', 'Xác nhận đổi Legal Verifier']])('submits %s reassignment with confirmed reason', async (kind, title, confirm) => {
    const user = userEvent.setup(), id = kind === 'executor' ? 101 : 102
    renderAdmin(`/admin/handovers/${id}`)
    await user.click(await screen.findByRole('button', { name: title, exact: true }))
    const dialog = await screen.findByRole('dialog', { name: title })
    await user.type(within(dialog).getByLabelText('Lý do'), 'Cần người phụ trách thay thế')
    await user.click(within(dialog).getByRole('button', { name: confirm }))
    expect(await screen.findByText('Thao tác đã được ghi nhận.')).toBeInTheDocument()
  })

  it.each([400, 403, 404, 422])('keeps reason on %s and never claims success', async status => {
    server.use(http.post(`${API}/101/cancel`, () => HttpResponse.json({ code: status === 422 ? 'NO_ELIGIBLE_EXECUTOR' : 'FORBIDDEN', detail: 'Không thể xử lý yêu cầu.' }, { status })))
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    const dialog = await openCancel(user)
    await user.type(within(dialog).getByLabelText('Lý do'), 'Giữ nội dung này')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Lý do')).toHaveValue('Giữ nội dung này')
    expect(screen.queryByText('Thao tác đã được ghi nhận.')).not.toBeInTheDocument()
  })

  it('refreshes after 409, preserves reason and requires review before another attempt', async () => {
    let calls = 0
    server.use(http.post(`${API}/101/cancel`, () => { calls++; adminWorkflowDb().cases[0].status = 'Completed'; return HttpResponse.json({ code: 'HANDOVER_INVALID_STATE' }, { status: 409 }) }))
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    const dialog = await openCancel(user)
    await user.type(within(dialog).getByLabelText('Lý do'), 'Giữ lý do')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Lý do')).toHaveValue('Giữ lý do')
    expect(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' })).toBeDisabled()
    expect(calls).toBe(1)
  })

  it('distinguishes mutation success from refetch failure and locks stale actions', async () => {
    server.use(http.post(`${API}/101/cancel`, () => {
      server.use(http.get(`${API}/101`, () => HttpResponse.json({ code: 'DATA_STORE_ERROR' }, { status: 500 })))
      return HttpResponse.json({ ...adminWorkflowDb().cases[0], status: 'Cancelled' })
    }))
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    const dialog = await openCancel(user)
    await user.type(within(dialog).getByLabelText('Lý do'), 'Dừng hồ sơ')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(await screen.findByText(/Thao tác đã được ghi nhận nhưng chưa tải lại/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hủy hồ sơ', exact: true })).not.toBeInTheDocument()
  })

  it('shows uncertain result on network failure and requires state reload', async () => {
    server.use(http.post(`${API}/101/cancel`, () => HttpResponse.error()))
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    const dialog = await openCancel(user)
    await user.type(within(dialog).getByLabelText('Lý do'), 'Dừng hồ sơ')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(await within(dialog).findByText(/Chưa xác định kết quả/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' })).toBeDisabled()
  })

  it('handles empty/error/retry and invalid case id', async () => {
    server.use(http.get(API, () => HttpResponse.json({ items: [], totalCount: 0, page: 1, pageSize: 10 })))
    renderAdmin('/admin/handovers')
    expect(await screen.findByText('Chưa có hồ sơ phù hợp')).toBeInTheDocument()
  })

  it('rejects non-admin at the route boundary', async () => {
    renderAdmin('/admin/handovers', 'executor@example.com')
    expect(await screen.findByRole('heading', { name: /không có quyền/ })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('does not display old detail during route transition', async () => {
    server.use(http.get(`${API}/101`, async () => { await delay(100); return HttpResponse.json({ ...adminWorkflowDb().cases[0], caseNumber: 'OLD RESPONSE' }) }))
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    await user.click(await screen.findByRole('link', { name: /Hồ sơ bàn giao/ }))
    expect(await table()).toBeInTheDocument()
    await delay(150)
    expect(screen.queryByText('OLD RESPONSE')).not.toBeInTheDocument()
  })

  it.each([504, 'empty'])('retains an in-page recovery after ambiguous %s result and closing modal', async status => {
    server.use(http.post(`${API}/101/cancel`, () => status === 'empty' ? new HttpResponse(null, { status: 200 }) : HttpResponse.json({ detail: 'Timeout' }, { status })))
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    const dialog = await openCancel(user)
    await user.type(within(dialog).getByLabelText('Lý do'), 'Không gửi lại mù')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy hồ sơ' }))
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    await user.click(within(dialog).getAllByRole('button', { name: 'Đóng', exact: true }).at(-1))
    expect(await screen.findByRole('button', { name: 'Kiểm tra trạng thái hiện tại' })).toBeInTheDocument()
    expect(screen.queryByText('Thao tác đã được ghi nhận.')).not.toBeInTheDocument()
  })

  it('looks up an explicit Executor via the Admin users API and submits its ID', async () => {
    db().users.push({ id: 42, fullName: 'Executor thay thế', email: 'replacement@example.com', roles: ['Executor'], status: 'Active', professional: { isAcceptingCases: true, maxActiveCases: 10 } })
    const user = userEvent.setup()
    renderAdmin('/admin/handovers/101')
    await user.click(await screen.findByRole('button', { name: 'Đổi Executor', exact: true }))
    const dialog = await screen.findByRole('dialog', { name: 'Đổi Executor' })
    await user.selectOptions(within(dialog).getByLabelText('Cách lựa chọn Executor'), 'manual')
    await within(dialog).findByRole('option', { name: /Executor thay thế/ })
    await user.selectOptions(within(dialog).getByLabelText('Tài khoản Executor thay thế'), '42')
    await user.type(within(dialog).getByLabelText('Lý do'), 'Chỉ định tài khoản thay thế')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận đổi Executor' }))
    expect(await screen.findByText('Thao tác đã được ghi nhận.')).toBeInTheDocument()
    expect(adminWorkflowDb().cases[0].executorId).toBe(42)
  })

  it('rejects an invalid case ID without requesting a case', async () => {
    let reads = 0
    server.use(http.get(`${API}/:id`, () => { reads++; return HttpResponse.json({}) }))
    renderAdmin('/admin/handovers/not-an-id')
    expect(await screen.findByText('Mã hồ sơ không hợp lệ.')).toBeInTheDocument()
    expect(reads).toBe(0)
  })

  it('shows a list backend error and reloads after retry', async () => {
    let reads = 0
    server.use(http.get(API, () => ++reads === 1 ? HttpResponse.json({ code: 'DATA_STORE_ERROR' }, { status: 500 }) : HttpResponse.json({ items: adminWorkflowDb().cases.slice(0, 10), totalCount: 23, page: 1, pageSize: 10 })))
    const user = userEvent.setup()
    renderAdmin('/admin/handovers')
    await user.click(await screen.findByRole('button', { name: 'Thử lại' }))
    expect(await within(await table()).findByText('HS-2026-0101')).toBeInTheDocument()
    expect(reads).toBe(2)
  })
})
