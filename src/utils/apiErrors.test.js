import { describe, expect, it } from 'vitest'
import { translateApiError, translateFieldErrors } from './apiErrors'

describe('translateApiError', () => {
  it('translateApiError_Override_Wins', () => {
    expect(translateApiError({ status: 401, message: 'x' }, { 401: 'Sai.' })).toBe('Sai.')
  })
  it('translateApiError_KnownEnglishMessage_Translated', () => {
    expect(translateApiError({ status: 409, message: 'Email already exists.' })).toBe('Email này đã được sử dụng.')
  })
  it('translateApiError_VietnameseMessage_KeptAsIs', () => {
    expect(translateApiError({ status: 400, message: 'Tên kho đã tồn tại.' })).toBe('Tên kho đã tồn tại.')
  })
  it('translateApiError_UnknownEnglishWithStatus_UsesStatusDefault', () => {
    expect(translateApiError({ status: 403, message: 'Forbidden' })).toMatch(/không có quyền/)
  })
  it('translateApiError_NetworkError_ConnectionMessage', () => {
    expect(translateApiError({ status: 0, message: '' })).toMatch(/kết nối/)
  })
  it('translateApiError_BeCode_TranslatedByCode', () => {
    expect(translateApiError({ status: 400, code: 'INVALID_OTP', message: 'x' })).toMatch(/Mã xác nhận không đúng/)
  })
  it('translateApiError_CodeOverride_WinsOverStatus', () => {
    expect(translateApiError({ status: 403, code: 'X' }, { X: 'Riêng.', 403: 'Theo status.' })).toBe('Riêng.')
  })
  it('translateApiError_BePasswordRule_Translated', () => {
    expect(translateApiError({ status: 400, message: 'Password must be 12-128 characters long.' }))
      .toBe('Mật khẩu phải dài từ 12 đến 128 ký tự.')
  })
  it('translateFieldErrors_BeValidation_VietnamesePerField', () => {
    const out = translateFieldErrors({ fieldErrors: { Password: ['Password must contain at least one letter and one digit.'] } })
    expect(out).toEqual({ password: 'Mật khẩu phải có ít nhất một chữ cái và một chữ số.' })
  })
  it('translateApiError_KnownCode_BeatsStatusOverride', () => {
    // Đăng nhập: 401 có nhiều nghĩa → code quyết định, không bị câu "sai mật khẩu" của status 401 che mất.
    const msg = translateApiError({ status: 401, code: 'ACCOUNT_LOCKED_OUT', message: 'x' }, { 401: 'Email hoặc mật khẩu không đúng.' })
    expect(msg).toMatch(/tạm bị khóa/)
  })
  it('translateApiError_GoogleUnavailable_TryLater', () => {
    expect(translateApiError({ status: 503, code: 'GOOGLE_UNAVAILABLE' })).toMatch(/Google đang tạm lỗi/)
  })
  it('translateApiError_BeneficiarySwaggerCodes_Translated', () => {
    expect(translateApiError({ status: 409, code: 'ALLOCATION_EXCEEDS_100' })).toMatch(/100%/)
    expect(translateApiError({ status: 422, code: 'CANNOT_ALLOCATE_TO_SELF' })).toMatch(/chính mình/)
    expect(translateApiError({ status: 422, code: 'BENEFICIARY_NOT_ELIGIBLE' })).toMatch(/đủ điều kiện/)
    expect(translateApiError({ status: 409, code: 'DUPLICATE_BENEFICIARY' })).toMatch(/đã được phân bổ/)
  })
  it('translateApiError_UnknownStatusAndMessage_ReturnsVietnameseFallback', () => {
    expect(translateApiError({ status: 418, message: 'teapot' })).toBe('Đã có lỗi xảy ra. Vui lòng thử lại.')
  })
})
