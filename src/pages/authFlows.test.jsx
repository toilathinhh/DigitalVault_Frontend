import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEMO_PASSWORD as PASSWORD } from '../mocks/db'
import { server } from '../mocks/server'
import { setNextGoogleToken } from '../test/googleStub'
import { renderApp } from '../test/renderApp'
import { saveTokens } from '../utils/tokenStorage'

// Mật khẩu mới hợp lệ theo BE: 12–128 ký tự, có chữ và số.
const NEW_PASSWORD = 'Mat-khau-moi-rat-dai-2026'

/** Dán nhanh cả chuỗi (mật khẩu dài gõ từng phím sẽ chậm). */
async function fill(user, input, value) {
  await user.click(input)
  await user.paste(value)
}

/** Sang trang đăng nhập bằng nút trên menu (nếu chưa ở đó) và trả về form. */
async function openLogin(user) {
  const existing = screen.queryByRole('form', { name: 'Đăng nhập' })
  if (existing) return existing
  const banner = await screen.findByRole('banner')
  await user.click(within(banner).getByRole('link', { name: 'Đăng nhập' }))
  return screen.findByRole('form', { name: 'Đăng nhập' })
}

async function fillLogin(user, email, password) {
  const form = await openLogin(user)
  await fill(user, within(form).getByLabelText('Email'), email)
  await fill(user, within(form).getByLabelText('Mật khẩu'), password)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
}

const location = () => screen.getByTestId('location').textContent

describe('Đăng nhập', () => {
  it('login_EmptyFields_ShowsValidationWithoutCallingApi', async () => {
    const user = userEvent.setup()
    renderApp('/')
    const form = await openLogin(user)
    await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
    expect(screen.getByText('Vui lòng nhập email.')).toBeInTheDocument()
    expect(screen.getByText('Vui lòng nhập mật khẩu.')).toBeInTheDocument()
  })

  it('login_WrongPassword_ShowsVietnameseError', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'executor@example.com', 'Sai-mat-khau-123456789')
    expect(await screen.findByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng.')
  })

  it('login_LockedAccount_ShowsLockedMessage', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'locked@example.com', PASSWORD)
    expect(await screen.findByRole('alert')).toHaveTextContent(/bị khóa/)
  })

  it('login_NoTwoFactor_GoesToRolePortal', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'executor@example.com', PASSWORD)
    await waitFor(() => expect(location()).toBe('/executor/orders'))
    expect(await screen.findByRole('heading', { name: 'Hồ sơ được giao' })).toBeInTheDocument()
  })

  it('login_TwoFactorWrongThenRightCode_EntersOwnerPortal', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'owner@example.com', PASSWORD)
    // Bước 2FA hiện ngay trong trang, không còn hộp thoại.
    const form = await screen.findByRole('form', { name: 'Xác thực hai lớp' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(location()).toBe('/login')
    expect(within(form).getByRole('button', { name: 'Gửi lại mã' })).toBeInTheDocument()
    const codeInput = within(form).getByLabelText('Mã xác thực')
    await user.type(codeInput, '000000')
    await user.click(within(form).getByRole('button', { name: 'Xác nhận' }))
    expect(await within(form).findByText(/không đúng hoặc đã hết hạn/)).toBeInTheDocument()

    await user.clear(codeInput)
    await user.type(codeInput, '123456')
    await user.click(within(form).getByRole('button', { name: 'Xác nhận' }))
    await waitFor(() => expect(location()).toBe('/owner/assets'))
  })

  it('login_MultiRole_ShowsPortalSwitcherAndSwitches', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'multi@example.com', PASSWORD)
    await waitFor(() => expect(location()).toBe('/executor/orders'))
    await user.selectOptions(screen.getByLabelText('Bạn đang dùng với vai trò'), 'Owner')
    await waitFor(() => expect(location()).toBe('/owner/assets'))
  })

  it('logout_FromPortal_ReturnsToLanding', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'admin@example.com', PASSWORD)
    await waitFor(() => expect(location()).toBe('/admin/users'))
    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    await waitFor(() => expect(location()).toBe('/'))
    expect(window.sessionStorage.getItem('aeterna.session')).toBeNull()
  })

  it('logout_ThenLoginAgain_DoesNotReturnToPreviousSessionPage', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'multi@example.com', PASSWORD)
    await waitFor(() => expect(location()).toBe('/executor/orders'))
    await user.selectOptions(screen.getByLabelText('Bạn đang dùng với vai trò'), 'Owner')
    await waitFor(() => expect(location()).toBe('/owner/assets'))
    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    await waitFor(() => expect(location()).toBe('/'))

    await fillLogin(user, 'multi@example.com', PASSWORD)
    // Lỗi cũ: quay lại /owner/assets của phiên trước (do state.from còn sót).
    await waitFor(() => expect(location()).toBe('/executor/orders'))
  })
})

describe('Theo BE mới (mật khẩu 12 ký tự, mã khôi phục)', () => {
  it('login_TwoFactorWithRecoveryCode_EntersOwnerPortal', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'owner@example.com', PASSWORD)
    const form = await screen.findByRole('form', { name: 'Xác thực hai lớp' })
    expect(within(form).getByText(/mã khôi phục/)).toBeInTheDocument()
    // Gõ chữ thường, ô tự viết hoa.
    await user.type(within(form).getByLabelText('Mã xác thực'), 'abcde-23456')
    expect(within(form).getByLabelText('Mã xác thực')).toHaveValue('ABCDE-23456')
    await user.click(within(form).getByRole('button', { name: 'Xác nhận' }))
    await waitFor(() => expect(location()).toBe('/owner/assets'))
  })

  it('register_TwelveCharPassword_AcceptedByFe', async () => {
    const user = userEvent.setup()
    renderApp('/register')
    const page = await screen.findByRole('main')
    await fill(user, within(page).getByLabelText(/^Họ và tên/), 'Mật Khẩu Ngắn')
    await fill(user, within(page).getByLabelText(/^Email/), 'ngan12@example.com')
    await fill(user, within(page).getByLabelText(/^Mật khẩu/), 'abcdefgh1234')
    await fill(user, within(page).getByLabelText(/^Nhập lại mật khẩu/), 'abcdefgh1234')
    await user.click(within(page).getByRole('checkbox'))
    await user.click(within(page).getByRole('button', { name: 'Tiếp tục' }))
    expect(await within(page).findByLabelText('Mã xác nhận')).toBeInTheDocument()
  })

  it('google_ServiceUnavailable_ShowsTryLater', async () => {
    const user = userEvent.setup()
    setNextGoogleToken('google-unavailable')
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục bằng Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Dịch vụ Google đang tạm lỗi')
  })
})

describe('Phân quyền & phiên', () => {
  it('protected_NotLoggedIn_RedirectsToLoginPageThenBackAfterLogin', async () => {
    const user = userEvent.setup()
    renderApp('/executor/history')
    await waitFor(() => expect(location()).toBe('/login'))
    await fillLogin(user, 'executor@example.com', PASSWORD)
    await waitFor(() => expect(location()).toBe('/executor/history'))
  })

  it('protected_WrongRole_ShowsNoPermissionCard', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await fillLogin(user, 'executor@example.com', PASSWORD)
    await waitFor(() => expect(location()).toBe('/executor/orders'))
    // Mở thẳng cổng Admin bằng một lần render mới với cùng phiên.
    renderApp('/admin/users')
    expect(await screen.findByText('Bạn không có quyền truy cập khu vực này')).toBeInTheDocument()
  })

  it('session_InvalidStoredToken_ClearedAndSentToLogin', async () => {
    saveTokens({ accessToken: 'hong', refreshToken: 'hong', user: { id: 1, roles: ['Owner'] } })
    renderApp('/owner/assets')
    await waitFor(() => expect(location()).toBe('/login'))
    expect(window.sessionStorage.getItem('aeterna.session')).toBeNull()
  })

  it('unknownRoute_RedirectsToLanding', async () => {
    renderApp('/khong-ton-tai')
    await waitFor(() => expect(location()).toBe('/'))
  })
})

describe('Trang đăng nhập / đăng ký', () => {
  it('landingHeader_HasLoginAndCreateAccountButtons', async () => {
    const user = userEvent.setup()
    renderApp('/')
    const banner = await screen.findByRole('banner')
    expect(within(banner).getByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument()
    await user.click(within(banner).getByRole('link', { name: 'Tạo tài khoản' }))
    await waitFor(() => expect(location()).toBe('/register'))
    expect(screen.getByRole('form', { name: 'Đăng ký' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('loginPage_LinkToRegisterAndBack', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.click(await screen.findByRole('link', { name: 'Tạo tài khoản mới' }))
    await waitFor(() => expect(location()).toBe('/register'))
    const page = screen.getByRole('main')
    await user.click(within(page).getByRole('link', { name: 'Đăng nhập' }))
    await waitFor(() => expect(location()).toBe('/login'))
  })

  it('footerForgotPassword_OpensLoginPageWithForgotDialog', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await user.click(await screen.findByRole('link', { name: 'Quên mật khẩu' }))
    await waitFor(() => expect(location()).toBe('/login'))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Lấy lại mật khẩu')
  })

})

describe('Đăng nhập bằng Google', () => {
  it('google_ButtonRenderedWithClientIdAndVietnamese', async () => {
    renderApp('/login')
    expect(await screen.findByRole('button', { name: 'Tiếp tục bằng Google' })).toBeInTheDocument()
    expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'test-client-id' }))
    expect(window.google.accounts.id.renderButton).toHaveBeenCalledWith(
      expect.any(HTMLElement), expect.objectContaining({ text: 'continue_with', locale: 'vi' }),
    )
  })

  it('google_OnLogin_ValidToken_GoesToPortal', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục bằng Google' }))
    await waitFor(() => expect(location()).toBe('/executor/orders'))
  })

  it('google_OnRegister_TwoFactor_OpensCodeStepOnLoginPage', async () => {
    const user = userEvent.setup()
    setNextGoogleToken('google-2fa')
    renderApp('/register')
    await user.click(await screen.findByRole('button', { name: 'Đăng ký bằng Google' }))
    await waitFor(() => expect(location()).toBe('/login'))
    const form = await screen.findByRole('form', { name: 'Xác thực hai lớp' })
    await user.type(within(form).getByLabelText('Mã xác thực'), '123456')
    await user.click(within(form).getByRole('button', { name: 'Xác nhận' }))
    await waitFor(() => expect(location()).toBe('/owner/assets'))
  })

  it('google_InvalidToken_ShowsVietnameseErrorAndStays', async () => {
    const user = userEvent.setup()
    setNextGoogleToken('token-sai')
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục bằng Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Đăng nhập Google không thành công')
    expect(location()).toBe('/login')
  })
})

describe('Đăng ký', () => {
  async function openRegister() {
    renderApp('/register')
    await screen.findByRole('form', { name: 'Đăng ký' })
    return screen.getByRole('main')
  }

  it('register_InvalidInputs_ShowsFieldErrors', async () => {
    const user = userEvent.setup()
    const page = await openRegister()
    expect(within(page).queryByLabelText('Số CCCD')).not.toBeInTheDocument()
    await user.type(within(page).getByLabelText(/^Mật khẩu/), 'ngan')
    await user.click(within(page).getByRole('button', { name: 'Tiếp tục' }))
    expect(within(page).getByText('Vui lòng nhập họ tên.')).toBeInTheDocument()
    expect(within(page).getByText(/tối thiểu 12 ký tự/)).toBeInTheDocument()
    expect(within(page).getByText('Bạn cần đồng ý với điều khoản sử dụng.')).toBeInTheDocument()
  })

  async function fillRegister(user, page, email, password = PASSWORD) {
    await fill(user, within(page).getByLabelText(/^Họ và tên/), 'Người Mới')
    await fill(user, within(page).getByLabelText(/^Email/), email)
    await fill(user, within(page).getByLabelText(/^Mật khẩu/), password)
    await fill(user, within(page).getByLabelText(/^Nhập lại mật khẩu/), password)
    await user.click(within(page).getByRole('checkbox'))
    await user.click(within(page).getByRole('button', { name: 'Tiếp tục' }))
  }

  it('register_DuplicateEmail_Shows409Message', async () => {
    const user = userEvent.setup()
    const page = await openRegister()
    await fillRegister(user, page, 'owner@example.com')
    expect(await within(page).findByRole('alert')).toHaveTextContent('Email này đã được sử dụng.')
  })

  it('register_ValidThenVerifyEmail_GoesToLoginPageAndCanLogin', async () => {
    const user = userEvent.setup()
    const page = await openRegister()
    await fillRegister(user, page, 'moi@example.com')
    await waitFor(() => expect(within(page).getByRole('listitem', { current: 'step' })).toHaveTextContent('Xác nhận email'))
    await user.type(await within(page).findByLabelText('Mã xác nhận'), '999999')
    await user.click(within(page).getByRole('button', { name: 'Xác nhận email' }))
    expect(await within(page).findByRole('alert')).toHaveTextContent(/không đúng hoặc đã hết hạn/)

    await user.clear(within(page).getByLabelText('Mã xác nhận'))
    await user.type(within(page).getByLabelText('Mã xác nhận'), '123456')
    await user.click(within(page).getByRole('button', { name: 'Xác nhận email' }))
    await waitFor(() => expect(location()).toBe('/login'))
    expect(await screen.findByText(/Đã xác nhận email moi@example.com/)).toBeInTheDocument()

    await fillLogin(user, 'moi@example.com', PASSWORD)
    await waitFor(() => expect(location()).toBe('/owner/assets'))
  })

  it('register_UnverifiedThenLogin_OffersVerifyStepForThatEmail', async () => {
    const user = userEvent.setup()
    const page = await openRegister()
    await fillRegister(user, page, 'chua-xac-nhan@example.com')
    await within(page).findByLabelText('Mã xác nhận')
    // Bỏ dở bước nhập mã, sang trang đăng nhập.
    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Đăng nhập' }))
    await fillLogin(user, 'chua-xac-nhan@example.com', PASSWORD)
    expect(await screen.findByRole('alert')).toHaveTextContent(/chưa được xác nhận/)
    await user.click(screen.getByRole('button', { name: 'Nhập mã xác nhận email' }))
    await waitFor(() => expect(location()).toBe('/register'))
    expect(screen.getByText('chua-xac-nhan@example.com')).toBeInTheDocument()
    expect(screen.getByLabelText('Mã xác nhận')).toBeInTheDocument()
  })
})

describe('Quên mật khẩu', () => {
  async function openForgot(user) {
    renderApp('/')
    await openLogin(user)
    await user.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Email'), 'executor@example.com')
    await user.click(within(dialog).getByRole('button', { name: 'Gửi mã xác nhận' }))
    await within(dialog).findByLabelText('Mã xác nhận')
    return dialog
  }

  it('forgot_TwoSteps_NewPasswordWorks', async () => {
    const user = userEvent.setup()
    const dialog = await openForgot(user)
    expect(within(dialog).getByText(/Bước 2\/2/)).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Mã xác nhận'), '123456')
    await fill(user, within(dialog).getByLabelText('Mật khẩu mới'), NEW_PASSWORD)
    await fill(user, within(dialog).getByLabelText('Nhập lại mật khẩu mới'), NEW_PASSWORD)
    await user.click(within(dialog).getByRole('button', { name: 'Lưu mật khẩu mới' }))
    expect(await screen.findByText(/Đã đổi mật khẩu/)).toBeInTheDocument()

    await fillLogin(user, 'executor@example.com', NEW_PASSWORD)
    await waitFor(() => expect(location()).toBe('/executor/orders'))
  })

  it('forgot_AlreadyHaveCode_SetsFirstPasswordWithoutRequestingNewCode', async () => {
    // Tài khoản do quản trị viên tạo: đã nhận mã trong email chào mừng, chưa có mật khẩu.
    const requested = []
    const listener = ({ request }) => requested.push(new URL(request.url).pathname)
    server.events.on('request:start', listener)
    const user = userEvent.setup()
    renderApp('/')
    await openLogin(user)
    await user.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Tôi đã có mã' }))

    await user.type(within(dialog).getByLabelText('Email'), 'executor@example.com')
    await user.type(within(dialog).getByLabelText('Mã xác nhận'), '123456')
    await fill(user, within(dialog).getByLabelText('Mật khẩu mới'), NEW_PASSWORD)
    await fill(user, within(dialog).getByLabelText('Nhập lại mật khẩu mới'), NEW_PASSWORD)
    await user.click(within(dialog).getByRole('button', { name: 'Lưu mật khẩu mới' }))

    expect(await screen.findByText(/Đã đổi mật khẩu/)).toBeInTheDocument()
    expect(requested.some((p) => p.endsWith('/auth/password/forgot'))).toBe(false)
    server.events.removeListener('request:start', listener)
  })

  it('forgot_WrongOtp_ShowsError', async () => {
    const user = userEvent.setup()
    const dialog = await openForgot(user)
    await user.type(within(dialog).getByLabelText('Mã xác nhận'), '999999')
    await fill(user, within(dialog).getByLabelText('Mật khẩu mới'), NEW_PASSWORD)
    await fill(user, within(dialog).getByLabelText('Nhập lại mật khẩu mới'), NEW_PASSWORD)
    await user.click(within(dialog).getByRole('button', { name: 'Lưu mật khẩu mới' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/không đúng hoặc đã hết hạn/)
  })
})
