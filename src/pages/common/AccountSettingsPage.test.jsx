import { beforeEach, describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as authApi from '../../callapi/authApi'
import { DEMO_OTP, DEMO_PASSWORD, DEMO_RECOVERY_CODE, resetDb } from '../../mocks/db'
import { resetOwnerDb } from '../../mocks/ownerDb'
import { renderApp } from '../../test/renderApp'
import { getSession, saveTokens } from '../../utils/tokenStorage'

describe('Trang Tài khoản & Bảo mật dùng chung cho mọi vai trò', () => {
  beforeEach(() => {
    resetDb()
    resetOwnerDb()
  })

  it('cho phép Người thi hành bấm vào khung tài khoản ở sidebar để mở /executor/account và cập nhật hồ sơ', async () => {
    const { tokens } = await authApi.login('executor@example.com', DEMO_PASSWORD)
    saveTokens(tokens)
    const user = userEvent.setup()

    renderApp('/executor/orders')

    const accountLink = await screen.findByRole('link', { name: /Mở cài đặt tài khoản và bảo mật/i })
    await user.click(accountLink)

    expect(await screen.findByRole('heading', { name: 'Tài khoản & Bảo mật' })).toBeInTheDocument()

    const nameInput = await screen.findByLabelText(/Họ và tên/i)
    await user.clear(nameInput)
    await user.type(nameInput, 'Trần Thi Hành Mới')
    const phoneInput = screen.getByLabelText(/Số điện thoại/i)
    await user.clear(phoneInput)
    await user.type(phoneInput, '0909123456')

    await user.click(screen.getByRole('button', { name: 'Lưu thông tin hồ sơ' }))
    expect(await screen.findByText('Đã cập nhật thông tin hồ sơ cá nhân.')).toBeInTheDocument()
    expect((await screen.findAllByText('Trần Thi Hành Mới')).length).toBeGreaterThan(0)
  })

  it('cho phép Người thụ hưởng đổi mật khẩu và bật 2FA bằng TOTP có mã QR + mã khôi phục một lần', async () => {
    const { tokens } = await authApi.login('beneficiary@example.com', DEMO_PASSWORD)
    saveTokens(tokens)
    const user = userEvent.setup()

    renderApp('/beneficiary/account')
    expect(await screen.findByRole('heading', { name: 'Tài khoản & Bảo mật' })).toBeInTheDocument()

    // Đổi mật khẩu (PROFILE-01)
    const prevAccess = getSession().accessToken
    await user.type(await screen.findByLabelText(/Mật khẩu hiện tại/i), DEMO_PASSWORD)
    await user.type(screen.getByLabelText(/^Mật khẩu mới/i), 'New-Vault-Pass-2026')
    await user.type(screen.getByLabelText(/Xác nhận mật khẩu mới/i), 'New-Vault-Pass-2026')
    await user.click(screen.getByRole('button', { name: 'Cập nhật mật khẩu' }))

    expect(await screen.findByText(/Đổi mật khẩu thành công\. Các phiên đăng nhập/i)).toBeInTheDocument()
    expect(getSession().accessToken).not.toBe(prevAccess)

    // Chuyển tab 2FA và bật TOTP có mã QR (AUTH-05)
    await user.click(screen.getByRole('tab', { name: /Xác thực hai lớp/i }))
    await user.click(await screen.findByRole('button', { name: 'Thiết lập ứng dụng xác thực' }))

    await user.type(screen.getByLabelText(/Xác nhận mật khẩu hiện tại/i), 'New-Vault-Pass-2026')
    await user.click(screen.getByRole('button', { name: 'Tạo mã QR thiết lập' }))

    // Mã QR + khóa bí mật thủ công hiển thị đầy đủ
    expect(await screen.findByAltText('Mã QR thiết lập ứng dụng xác thực')).toBeInTheDocument()
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Bước 2: Nhập mã 6 chữ số/i), DEMO_OTP)
    await user.click(screen.getByRole('button', { name: 'Xác nhận và bật 2FA' }))

    // Modal mã khôi phục hiển thị một lần
    const modal = await screen.findByRole('dialog')
    expect(within(modal).getByText(DEMO_RECOVERY_CODE)).toBeInTheDocument()
    await user.click(within(modal).getByRole('button', { name: /Tôi đã lưu an toàn/i }))
    expect(await screen.findByText(/Đã bật · Ứng dụng xác thực/i)).toBeInTheDocument()
  })

  it('hiển thị danh sách phiên kèm IP/thiết bị, thu hồi phiên khác và xem nhật ký hoạt động cá nhân', async () => {
    // Tạo 2 phiên cho cùng một Người thẩm định
    await authApi.login('verifier@example.com', DEMO_PASSWORD)
    const second = (await authApi.login('verifier@example.com', DEMO_PASSWORD)).tokens
    saveTokens(second)
    const user = userEvent.setup()

    renderApp('/verifier/account?tab=sessions')

    expect(await screen.findByText('Phiên hiện tại')).toBeInTheDocument()
    expect(screen.getByText('Thiết bị khác')).toBeInTheDocument()
    expect(screen.getAllByText(/IP: 14\.232\.180\.42/i).length).toBeGreaterThanOrEqual(2)

    // Thu hồi phiên trên thiết bị khác (PROFILE-02)
    const revokeBtns = screen.getAllByRole('button', { name: 'Thu hồi phiên' })
    await user.click(revokeBtns[1])
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Thu hồi phiên' }))

    expect(await screen.findByText(/Đã thu hồi phiên đăng nhập trên thiết bị đã chọn/i)).toBeInTheDocument()
    expect(screen.queryByText('Thiết bị khác')).not.toBeInTheDocument()

    // Chuyển sang tab Nhật ký hoạt động cá nhân (AUDIT-01)
    await user.click(screen.getByRole('tab', { name: /Nhật ký hoạt động/i }))
    expect(await screen.findByText('Thu hồi phiên đăng nhập')).toBeInTheDocument()
  })
})
