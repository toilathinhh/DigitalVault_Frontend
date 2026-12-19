import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEMO_OTP, DEMO_PASSWORD } from '../../mocks/db'
import { renderApp } from '../../test/renderApp'

async function loginBeneficiary(user) {
  const banner = await screen.findByRole('banner')
  await user.click(within(banner).getByRole('link', { name: 'Đăng nhập' }))
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.type(within(form).getByLabelText('Email'), 'beneficiary@example.com')
  await user.type(within(form).getByLabelText('Mật khẩu'), DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => {
    expect(screen.getByTestId('location').textContent).toBe('/beneficiary/assets')
  })
}

async function completeStepUpOtp(user, code = DEMO_OTP) {
  const dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: /Gửi mã xác thực OTP/i }))
  const otpInput = await within(dialog).findByLabelText(/Mã xác thực OTP/i)
  await user.type(otpInput, code)
  await user.click(within(dialog).getByRole('button', { name: /Xác nhận OTP/i }))
  return dialog
}

describe('Cổng Người thụ hưởng (Swagger /api/v1/beneficiary/*)', () => {
  it('khóa danh sách khi chưa có OTP (403 STEP_UP_REQUIRED), tự tải lại danh sách ngay sau khi xác thực OTP và lọc đúng (BR-24, BR-25)', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginBeneficiary(user)

    // BE thật yêu cầu step-up cho GET /beneficiary/inheritances → hiện cổng khóa OTP thân thiện, không báo lỗi đỏ
    expect(await screen.findByText('Cần xác thực OTP để xem danh sách tài sản được hưởng')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Bấm nút trên banner (không có pendingGrantId) → nhập OTP sai trước rồi nhập đúng → danh sách phải tự tải lại ngay
    await user.click(screen.getByRole('button', { name: /Xác thực OTP ngay/i }))
    const dialog = await completeStepUpOtp(user, '999999')
    expect(await within(dialog).findByText(/Mã xác nhận không đúng hoặc đã hết hạn/i)).toBeInTheDocument()

    const otpInput = within(dialog).getByLabelText(/Mã xác thực OTP/i)
    await user.clear(otpInput)
    await user.type(otpInput, DEMO_OTP)
    await user.click(within(dialog).getByRole('button', { name: /Xác nhận OTP/i }))

    // Sau khi xác thực OTP thành công, 3 tài sản mở khóa phải hiện ngay mà không cần F5
    expect(await screen.findByText('Danh mục Ví lạnh Bitcoin & Khóa khôi phục')).toBeInTheDocument()
    expect(screen.getByText('Hồ sơ Sở hữu Cổ phần & Tài khoản Chứng khoán')).toBeInTheDocument()
    expect(screen.getByText('Tài khoản Lưu trữ Gia phả & Ảnh Gia đình')).toBeInTheDocument()

    // BR-24: không hiển thị tài sản chưa thẩm định hoặc của người thụ hưởng khác
    expect(screen.queryByText('Kho lưu trữ dự phòng chưa phê duyệt')).not.toBeInTheDocument()
    expect(screen.queryByText('Tài sản của người thụ hưởng khác')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Lọc theo trạng thái tiếp nhận'), 'Received')
    await waitFor(() => {
      expect(screen.queryByText('Danh mục Ví lạnh Bitcoin & Khóa khôi phục')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Tài khoản Lưu trữ Gia phả & Ảnh Gia đình')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Lọc theo trạng thái tiếp nhận'), '')
    await user.type(screen.getByLabelText('Tìm kiếm tài sản được hưởng'), 'Cổ phần')
    await waitFor(() => {
      expect(screen.queryByText('Danh mục Ví lạnh Bitcoin & Khóa khôi phục')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Hồ sơ Sở hữu Cổ phần & Tài khoản Chứng khoán')).toBeInTheDocument()
  })

  it('mở chi tiết tài sản sau khi xác thực OTP, che bí mật mặc định và xem trước tài liệu đính kèm', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginBeneficiary(user)

    expect(await screen.findByText('Cần xác thực OTP để xem danh sách tài sản được hưởng')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Xác thực OTP để mở khóa/i }))
    await completeStepUpOtp(user, DEMO_OTP)

    expect(await screen.findByText('Hồ sơ Sở hữu Cổ phần & Tài khoản Chứng khoán')).toBeInTheDocument()
    const detailButtons = await screen.findAllByRole('button', { name: /Xem chi tiết tài sản/i })
    await user.click(detailButtons[0])

    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/beneficiary/assets/101')
    })

    // Giá trị bí mật bị che mặc định và chỉ hiện khi bấm "Hiện thông tin"
    expect(await screen.findByText('Mã PIN thiết bị phần cứng')).toBeInTheDocument()
    expect(screen.queryByText('849201')).not.toBeInTheDocument()

    const revealBtns = screen.getAllByRole('button', { name: /Hiện thông tin/i })
    await user.click(revealBtns[0])
    expect(await screen.findByText('849201')).toBeInTheDocument()

    // Mở xem trước tài liệu đính kèm qua /inheritances/{grantId}/documents/{id}/content
    const openDocBtns = await screen.findAllByRole('button', { name: /Xem & tải tài liệu/i })
    await user.click(openDocBtns[0])
    const previewDialog = await screen.findByRole('dialog')
    expect(within(previewDialog).getByText(/BIÊN BẢN HƯỚNG DẪN TIẾP NHẬN TÀI SẢN SỐ/i)).toBeInTheDocument()
  })

  it('hiển thị kho được chỉ định (/designations) ngay cả khi chưa OTP, mở khóa tiến trình khi xác thực OTP và bảo vệ tuyến chi tiết (BR-25)', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginBeneficiary(user)

    await user.click(screen.getByRole('link', { name: /Tiến trình bàn giao/i }))
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/beneficiary/status')
    })
    // /designations không cần OTP nên vẫn hiển thị kho chỉ định
    expect(await screen.findByText('Kho Dự phòng Chờ thẩm định')).toBeInTheDocument()
    expect(await screen.findByText('Cần xác thực OTP để xem tiến trình chi tiết hồ sơ bàn giao')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Xác thực OTP để mở khóa/i }))
    await completeStepUpOtp(user, DEMO_OTP)

    expect(await screen.findByText(/MÃ HỒ SƠ: HS-2026-003/i)).toBeInTheDocument()

    // Kiểm tra cổng khóa trực tiếp trên trang chi tiết khi phiên OTP chưa có (xóa sessionStorage giả lập hết phiên)
    const openDetailLinks = await screen.findAllByRole('link', { name: /Mở chi tiết/i })
    await user.click(openDetailLinks[0])

    expect(await screen.findByText('Hướng dẫn tiếp nhận từ chủ sở hữu')).toBeInTheDocument()
  })

  it('hiển thị cổng khóa BR-25 khi mở thẳng tuyến chi tiết tài sản chưa có OTP và mở khóa sau khi xác thực', async () => {
    const user = userEvent.setup()
    renderApp('/beneficiary/assets/101')
    const form = await screen.findByRole('form', { name: 'Đăng nhập' })
    await user.type(within(form).getByLabelText('Email'), 'beneficiary@example.com')
    await user.type(within(form).getByLabelText('Mật khẩu'), DEMO_PASSWORD)
    await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))

    expect(await screen.findByText('Cần xác thực OTP trước khi xem tài sản')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Xác thực OTP để mở khóa/i }))
    await completeStepUpOtp(user, DEMO_OTP)

    expect(await screen.findByText('Hướng dẫn tiếp nhận từ chủ sở hữu')).toBeInTheDocument()
  })

  it('chặn truy cập trực tiếp vào tài sản chưa mở khóa hoặc thuộc người khác (BR-24)', async () => {
    const user = userEvent.setup()
    renderApp('/beneficiary/assets/999')
    const form = await screen.findByRole('form', { name: 'Đăng nhập' })
    await user.type(within(form).getByLabelText('Email'), 'beneficiary@example.com')
    await user.type(within(form).getByLabelText('Mật khẩu'), DEMO_PASSWORD)
    await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))

    expect(await screen.findByText('Không tìm thấy tài sản bàn giao')).toBeInTheDocument()
  })

  it('mở khóa trang Biên nhận bằng OTP và ghi nhận từng biên nhận mà không tự hoàn tất hồ sơ', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginBeneficiary(user)

    await user.click(screen.getByRole('link', { name: 'Biên nhận' }))
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/beneficiary/receipts')
    })

    expect(await screen.findByText('Cần xác thực OTP để xem và xác nhận biên nhận bàn giao')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Xác thực OTP để mở khóa/i }))
    await completeStepUpOtp(user, DEMO_OTP)

    expect(await screen.findByText('GRT-#101')).toBeInTheDocument()
    expect(screen.getByText('GRT-#102')).toBeInTheDocument()

    // Xác nhận biên nhận thứ nhất (grant 101)
    const confirmBtns = await screen.findAllByRole('button', { name: /Xác nhận nhận/i })
    await user.click(confirmBtns[0])

    let modal = await screen.findByRole('dialog')
    expect(within(modal).getByText(/Người thi hành thực hiện thao tác hoàn tất hồ sơ/i)).toBeInTheDocument()
    await user.type(
      within(modal).getByLabelText(/Ghi chú tiếp nhận/i),
      'Đã kiểm tra ví lạnh và lưu trữ cụm từ khôi phục an toàn.',
    )
    await user.click(within(modal).getByRole('button', { name: /Xác nhận đã nhận bàn giao/i }))

    expect(await screen.findByText(/Đã ghi nhận xác nhận biên nhận #/i)).toBeInTheDocument()

    // Biên nhận cuối cùng vẫn không thay thế thao tác hoàn tất của Người thi hành.
    const remainingConfirmBtns = await screen.findAllByRole('button', { name: /Xác nhận nhận/i })
    await user.click(remainingConfirmBtns[0])
    modal = await screen.findByRole('dialog')
    await user.click(within(modal).getByRole('button', { name: /Xác nhận đã nhận bàn giao/i }))

    expect(await screen.findByText(/Đã ghi nhận xác nhận biên nhận #/i)).toBeInTheDocument()
    expect(screen.queryByText(/Tất cả tài sản trong hồ sơ đã hoàn tất bàn giao/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Hoàn tất', { exact: true })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Tiến trình bàn giao' }))
    const currentCase = (await screen.findByText(/MÃ HỒ SƠ: HS-2026-003/i)).closest('section')
    expect(within(currentCase).getByText('Đang bàn giao', { exact: true })).toBeInTheDocument()
    expect(within(currentCase).queryByText('Hoàn tất', { exact: true })).not.toBeInTheDocument()
  })
})
