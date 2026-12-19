import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import * as authApi from '../../callapi/authApi'
import { DEMO_PASSWORD, resetDb } from '../../mocks/db'
import { resetAdminMonitoringMock } from '../../mocks/handlers/adminMonitoringHandlers'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import { saveTokens } from '../../utils/tokenStorage'

async function loginAsAdminSession() {
  const { tokens } = await authApi.login('admin@example.com', DEMO_PASSWORD)
  saveTokens(tokens)
}

describe('Quản trị — Cảnh báo bảo mật, Tích hợp dịch vụ & Nhật ký kiểm toán', () => {
  beforeEach(() => {
    resetDb()
    resetAdminMonitoringMock()
  })

  it('Cảnh báo bảo mật: lọc theo mức độ/trạng thái, đánh dấu đã xử lý kèm ghi chú và xử lý 409', async () => {
    await loginAsAdminSession()
    const user = userEvent.setup()

    renderApp('/admin/security-alerts')

    const table = await screen.findByRole('table', { name: 'Danh sách cảnh báo bảo mật hệ thống' })
    expect(within(table).getByText('Đăng nhập sai nhiều lần liên tiếp')).toBeInTheDocument()
    expect(within(table).getByText('Truy cập từ địa chỉ IP bất thường')).toBeInTheDocument()

    // Lọc theo trạng thái Open
    await user.selectOptions(screen.getByLabelText('Lọc theo trạng thái'), 'Open')
    await waitFor(() => {
      expect(within(screen.getByRole('table')).queryByText('Truy cập từ địa chỉ IP bất thường')).not.toBeInTheDocument()
    })
    expect(within(screen.getByRole('table')).getByText('Đăng nhập sai nhiều lần liên tiếp')).toBeInTheDocument()

    // Lọc theo mức độ High
    await user.selectOptions(screen.getByLabelText('Lọc theo mức độ'), 'High')
    await waitFor(() => {
      expect(within(screen.getByRole('table')).queryByText('Đăng nhập sai nhiều lần liên tiếp')).not.toBeInTheDocument()
    })
    expect(within(screen.getByRole('table')).getByText('Xác thực OTP bước hai thất bại nhiều lần')).toBeInTheDocument()

    // Mở modal xử lý cảnh báo #502
    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Xử lý' }))
    const modal = await screen.findByRole('dialog')

    // Thử gửi thiếu ghi chú -> báo lỗi validation
    await user.click(within(modal).getByRole('button', { name: 'Đánh dấu đã xử lý' }))
    expect(await within(modal).findByText('Vui lòng nhập ghi chú xử lý cảnh báo.')).toBeInTheDocument()

    // Nhập ghi chú và xác nhận
    await user.type(within(modal).getByLabelText(/Ghi chú xử lý/i), 'Đã xác minh với người thụ hưởng và cấp lại OTP.')
    await user.click(within(modal).getByRole('button', { name: 'Đánh dấu đã xử lý' }))

    expect(await screen.findByText('Đã đánh dấu xử lý cảnh báo #502.')).toBeInTheDocument()

    // Xóa bộ lọc và mở lại #502 ở trạng thái Đã xử lý để xem resolutionNote
    await user.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }))
    const updatedTable = await screen.findByRole('table', { name: 'Danh sách cảnh báo bảo mật hệ thống' })
    const row502 = within(updatedTable).getByText('Xác thực OTP bước hai thất bại nhiều lần').closest('tr')
    await user.click(within(row502).getByRole('button', { name: 'Xem chi tiết' }))

    const detailModal = await screen.findByRole('dialog')
    expect(within(detailModal).getByText('Đã xác minh với người thụ hưởng và cấp lại OTP.')).toBeInTheDocument()

    // Kiểm tra thông báo 409 ALERT_ALREADY_RESOLVED khi cảnh báo bị xử lý trùng
    await user.click(within(detailModal).getByRole('button', { name: 'Đóng' }))
    const row501 = within(updatedTable).getByText('Đăng nhập sai nhiều lần liên tiếp').closest('tr')
    await user.click(within(row501).getByRole('button', { name: 'Xử lý' }))
    const conflictModal = await screen.findByRole('dialog')

    server.use(
      http.post('*/api/v1/admin/security-alerts/:alertId/resolve', () =>
        HttpResponse.json(
          { status: 409, code: 'ALERT_ALREADY_RESOLVED', detail: 'Already resolved' },
          { status: 409 },
        ),
      ),
    )

    await user.type(within(conflictModal).getByLabelText(/Ghi chú xử lý/i), 'Ghi chú xử lý trùng.')
    await user.click(within(conflictModal).getByRole('button', { name: 'Đánh dấu đã xử lý' }))
    expect(await within(conflictModal).findByText('Cảnh báo này đã được xử lý trước đó.')).toBeInTheDocument()
  })

  it('Tích hợp dịch vụ: trạng thái NotConfigured hiện "Chưa cấu hình"; email và VNPay không nằm trong lưới chung', async () => {
    server.use(http.get('*/api/v1/admin/integrations', () => HttpResponse.json([
      { code: 'email', displayName: 'Email delivery (SMTP)', provider: 'smtp-relay.brevo.com:587', isEnabled: true, lastCheckedAt: null, lastCheckStatus: 'Healthy' },
      { code: 'EKYC_PROVIDER', displayName: 'eKYC', provider: 'VNPT', isEnabled: true, lastCheckedAt: null, lastCheckStatus: 'NotConfigured' },
      { code: 'vnpay', displayName: 'VNPay gateway', provider: 'VNPay', isEnabled: true, lastCheckedAt: null, lastCheckStatus: null },
    ])))
    const user = userEvent.setup()
    renderApp('/login')
    const form = await screen.findByRole('form', { name: 'Đăng nhập' })
    await user.type(within(form).getByLabelText('Email'), 'admin@example.com')
    await user.type(within(form).getByLabelText('Mật khẩu'), DEMO_PASSWORD)
    await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/admin/users'))
    renderApp('/admin/integrations')
    expect(await screen.findByText('eKYC')).toBeInTheDocument()
    expect(screen.queryByText('Email delivery (SMTP)')).not.toBeInTheDocument()
    expect(screen.getByText('Chưa cấu hình', { selector: '.adm-integration-row *' })).toBeInTheDocument()
    expect(screen.queryByText('VNPay gateway')).not.toBeInTheDocument()
  })

  it('Tích hợp dịch vụ: hiển thị trạng thái bật/tắt và kiểm tra kết nối trực tiếp', async () => {
    await loginAsAdminSession()
    const user = userEvent.setup()

    renderApp('/admin/integrations')

    const listRegion = await screen.findByRole('region', { name: 'Danh sách tích hợp dịch vụ' })
    expect(within(listRegion).queryByText('Email delivery (SMTP)')).not.toBeInTheDocument()
    expect(within(listRegion).getByText('Sao lưu mã hóa đám mây')).toBeInTheDocument()

    // Kiểm tra kết nối dịch vụ đang bật (eKYC) -> thành công
    const checkButtons = within(listRegion).getAllByRole('button', { name: 'Kiểm tra kết nối' })
    await user.click(checkButtons[0])
    expect(await screen.findByText('Kiểm tra kết nối thành công')).toBeInTheDocument()
    expect(screen.getByText(/độ trễ 42ms/i)).toBeInTheDocument()

    // Kiểm tra kết nối dịch vụ đang tắt (CLOUD_BACKUP) -> thất bại rõ ràng
    await user.click(checkButtons[2])
    expect(await screen.findByText('Kiểm tra kết nối thất bại')).toBeInTheDocument()
    expect(screen.getByText(/hiện đang tắt cấu hình/i)).toBeInTheDocument()
  })

  it('Nhật ký kiểm toán: lọc đa trường, kiểm tra ngày hợp lệ, xóa lọc và mở chi tiết GET /audit-logs/{id}', async () => {
    await loginAsAdminSession()
    const user = userEvent.setup()

    renderApp('/admin/audit-logs')

    const table = await screen.findByRole('table', { name: 'Danh sách nhật ký kiểm toán hệ thống' })
    expect(within(table).getByText('LOGIN_FAILED')).toBeInTheDocument()
    expect(within(table).getByText('LOCK_USER')).toBeInTheDocument()
    // Đối tượng: ưu tiên entityName của BE; entityName null thì quay về "Loại #id".
    expect(within(table).getByText('HS-2026-012 · Kho đầu tư')).toBeInTheDocument()
    expect(within(table).queryByText('Hồ sơ bàn giao #12')).toBeInTheDocument() // dòng 9004 chưa có entityName
    expect(within(table).getByText('Kho #1')).toBeInTheDocument()

    // Kiểm tra validate ngày: Từ ngày > Đến ngày
    await user.type(screen.getByLabelText('Từ ngày'), '2026-12-10')
    await user.type(screen.getByLabelText('Đến ngày'), '2026-12-01')
    await user.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }))
    expect(await screen.findByText('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')).toBeInTheDocument()

    // Xóa ngày sai và lọc theo Action + Outcome
    await user.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }))
    await user.type(screen.getByLabelText('Hành động'), 'LOCK_USER')
    await user.selectOptions(screen.getByLabelText('Kết quả'), 'Success')
    await user.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }))

    await waitFor(() => {
      expect(within(screen.getByRole('table')).queryByText('LOGIN_FAILED')).not.toBeInTheDocument()
    })
    expect(within(screen.getByRole('table')).getByText('LOCK_USER')).toBeInTheDocument()

    // Mở chi tiết bản ghi qua GET /admin/audit-logs/{id}
    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Xem' }))
    const modal = await screen.findByRole('dialog')
    expect(await within(modal).findByText('#9006')).toBeInTheDocument()
    expect(within(modal).getByText('14.232.180.42')).toBeInTheDocument()
    expect(within(modal).getByText(/Kho|Tài khoản #5/)).toBeInTheDocument()
  })

  it('Chặn tài khoản không phải Admin truy cập /admin/security-alerts', async () => {
    const { tokens } = await authApi.login('beneficiary@example.com', DEMO_PASSWORD)
    saveTokens(tokens)

    renderApp('/admin/security-alerts')

    expect(await screen.findByText(/Bạn không có quyền truy cập/i)).toBeInTheDocument()
  })
})
