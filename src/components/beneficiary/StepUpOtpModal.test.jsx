import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as beneficiaryApi from '../../callapi/beneficiaryApi'
import StepUpOtpModal from './StepUpOtpModal'

describe('StepUpOtpModal (B02 — OTP 6 chữ số, đếm ngược gửi lại 60s, tối đa 5 lần thử)', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('che bớt email, khóa nút Gửi lại mã 60 giây sau khi gửi và mở lại khi hết 60 giây', async () => {
    vi.useFakeTimers()
    const requestSpy = vi
      .spyOn(beneficiaryApi, 'requestStepUpOtp')
      .mockResolvedValue({ challengeId: 'chg-1', channelHint: 'be***@example.com' })

    render(<StepUpOtpModal show onHide={() => {}} channelHint="beneficiary@example.com" onVerified={() => {}} />)

    // Che bớt email trước khi gửi
    expect(screen.getByText('(be***@example.com)')).toBeInTheDocument()

    // Bấm gửi OTP lần đầu
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Gửi mã xác thực OTP/i }))
    })
    expect(requestSpy).toHaveBeenCalledTimes(1)

    // Nút gửi lại bị khóa với đếm ngược 60s
    const resendBtn = screen.getByRole('button', { name: /Gửi lại sau 60s/i })
    expect(resendBtn).toBeDisabled()

    // Giảm sau 10 giây -> 50s
    await act(async () => {
      vi.advanceTimersByTime(10000)
    })
    expect(screen.getByRole('button', { name: /Gửi lại sau 50s/i })).toBeDisabled()

    // Hết 60 giây -> nút Gửi lại mã mở khóa lại
    await act(async () => {
      vi.advanceTimersByTime(50000)
    })
    const activeResendBtn = screen.getByRole('button', { name: 'Gửi lại mã' })
    expect(activeResendBtn).toBeEnabled()

    // Bấm gửi lại -> gọi API lần 2 và đặt lại đếm ngược 60s
    await act(async () => {
      fireEvent.click(activeResendBtn)
    })
    expect(requestSpy).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: /Gửi lại sau 60s/i })).toBeDisabled()
  })

  it('bắt lỗi OTP chưa đủ 6 chữ số và khóa xác nhận sau 5 lần nhập sai', async () => {
    vi.spyOn(beneficiaryApi, 'requestStepUpOtp').mockResolvedValue({
      challengeId: 'chg-2',
      channelHint: 'be***@example.com',
    })
    vi.spyOn(beneficiaryApi, 'verifyStepUpOtp').mockRejectedValue({
      status: 400,
      code: 'INVALID_OTP',
      message: 'Invalid OTP',
    })

    render(<StepUpOtpModal show onHide={() => {}} channelHint="beneficiary@example.com" onVerified={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: /Gửi mã xác thực OTP/i }))
    const input = await screen.findByLabelText(/Mã xác thực OTP/i)

    // Nhập thiếu 6 số -> lỗi validation
    fireEvent.change(input, { target: { value: '123' } })
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận OTP/i }))
    expect(await screen.findByText('Mã xác thực phải gồm đúng 6 chữ số.')).toBeInTheDocument()

    // Nhập sai 5 lần liên tiếp -> khóa xác nhận và yêu cầu gửi mã mới
    fireEvent.change(input, { target: { value: '999999' } })
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận OTP/i }))
      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument()
      })
    }

    expect(screen.getByText(/quá 5 lần/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Xác nhận OTP/i })).toBeDisabled()
    expect(input).toBeDisabled()
  })
})
