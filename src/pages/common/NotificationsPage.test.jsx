import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { DEMO_PASSWORD } from '../../mocks/db'

// Mật khẩu demo của mock (đúng quy tắc BE: 12–128 ký tự, có chữ và số).
const PASSWORD = DEMO_PASSWORD

async function loginAs(user, email) {
  const banner = await screen.findByRole('banner')
  await user.click(within(banner).getByRole('link', { name: 'Đăng nhập' }))
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.type(within(form).getByLabelText('Email'), email)
  await user.type(within(form).getByLabelText('Mật khẩu'), PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
}

const currentPath = () => screen.getByTestId('location').textContent

describe('Thông báo nghiệp vụ', () => {
  it('hiển thị số chưa đọc trên thanh bên và lọc theo trạng thái của tài khoản Người thụ hưởng', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginAs(user, 'beneficiary@example.com')

    await waitFor(() => expect(currentPath()).toBe('/beneficiary/assets'))
    expect(await screen.findByLabelText('2 thông báo chưa đọc')).toHaveTextContent('2')

    await user.click(screen.getByRole('link', { name: /Thông báo/i }))
    await waitFor(() => expect(currentPath()).toBe('/beneficiary/notifications'))

    expect(await screen.findByText('Bạn có tài sản số mới được mở quyền bàn giao')).toBeInTheDocument()
    expect(screen.getByText('Nhắc nhở xác nhận biên nhận bàn giao BN-2026-014')).toBeInTheDocument()
    // Không hiển thị thông báo thuộc cổng khác
    expect(screen.queryByText('Hồ sơ HS-2026-004 mới nộp chờ thẩm định')).not.toBeInTheDocument()
    expect(screen.queryByText('Cảnh báo nhiều lần đăng nhập sai liên tiếp')).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Chưa đọc/i }))
    await waitFor(() => {
      expect(screen.queryByText('Biên nhận bàn giao BN-2025-072 đã hoàn tất lưu trữ')).not.toBeInTheDocument()
    })

    expect(screen.queryByLabelText('Tìm kiếm thông báo')).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Đã đọc' }))
    expect(await screen.findByText('Biên nhận bàn giao BN-2025-072 đã hoàn tất lưu trữ')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByText('Nhắc nhở xác nhận biên nhận bàn giao BN-2026-014')).not.toBeInTheDocument()
    })
  })

  it('xem chi tiết tự đánh dấu đã đọc và cập nhật huy hiệu mà không dựng liên kết ngoài DTO', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginAs(user, 'beneficiary@example.com')

    await waitFor(() => expect(currentPath()).toBe('/beneficiary/assets'))
    await user.click(screen.getByRole('link', { name: /Thông báo/i }))
    await waitFor(() => expect(currentPath()).toBe('/beneficiary/notifications'))

    const targetItem = (await screen.findByText('Nhắc nhở xác nhận biên nhận bàn giao BN-2026-014')).closest('li')
    await user.click(within(targetItem).getByRole('button', { name: 'Xem chi tiết' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/mã biên nhận BN-2026-014/)).toBeInTheDocument()
    expect(await screen.findByLabelText('1 thông báo chưa đọc')).toHaveTextContent('1')

    expect(within(dialog).queryByRole('button', { name: /Đi tới mục liên quan/i })).not.toBeInTheDocument()
    await user.click(within(dialog).getAllByRole('button', { name: 'Đóng', exact: true }).at(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(currentPath()).toBe('/beneficiary/notifications')
  })

  it('đánh dấu tất cả đã đọc làm sạch bộ đếm và tách biệt thông báo giữa các vai trò', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginAs(user, 'verifier@example.com')

    await waitFor(() => expect(currentPath()).toBe('/verifier/pending'))
    expect(await screen.findByLabelText('2 thông báo chưa đọc')).toHaveTextContent('2')

    await user.click(screen.getByRole('link', { name: /Thông báo/i }))
    await waitFor(() => expect(currentPath()).toBe('/verifier/notifications'))

    expect(await screen.findByText('Hồ sơ HS-2026-004 mới nộp chờ thẩm định')).toBeInTheDocument()
    expect(screen.queryByText('Bạn có tài sản số mới được mở quyền bàn giao')).not.toBeInTheDocument()

    const markAllBtn = screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' })
    await user.click(markAllBtn)

    await waitFor(() => {
      expect(screen.queryByLabelText(/thông báo chưa đọc/i)).not.toBeInTheDocument()
      expect(markAllBtn).toBeDisabled()
    })
  })
})
