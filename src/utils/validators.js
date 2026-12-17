// Kiểm tra sớm phía FE, bám theo swagger BE /api/v1 (minLength/maxLength + mô tả mật khẩu). BE luôn kiểm tra lại.
export const LIMITS = Object.freeze({
  fullName: 100,
  email: 150,
  phone: 20,
  identityNumber: 20,
  passwordMin: 12,
  passwordMax: 128,
})

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const HAS_LETTER = /\p{L}/u
const HAS_DIGIT = /\d/

export function validateEmail(value) {
  const v = (value ?? '').trim()
  if (!v) return 'Vui lòng nhập email.'
  if (v.length > LIMITS.email) return `Email tối đa ${LIMITS.email} ký tự.`
  if (!EMAIL_RE.test(v)) return 'Email không hợp lệ.'
  return ''
}

/** Mật khẩu khi đăng nhập: chỉ cần có. */
export function validateLoginPassword(value) {
  return value ? '' : 'Vui lòng nhập mật khẩu.'
}

/** Mật khẩu mới theo BE: 12–128 ký tự, có ít nhất một chữ cái và một chữ số (không bắt ký tự đặc biệt). */
export function validateNewPassword(value) {
  const v = value ?? ''
  if (!v) return 'Vui lòng nhập mật khẩu.'
  if (v.length < LIMITS.passwordMin) return `Mật khẩu tối thiểu ${LIMITS.passwordMin} ký tự.`
  if (v.length > LIMITS.passwordMax) return `Mật khẩu tối đa ${LIMITS.passwordMax} ký tự.`
  if (!HAS_LETTER.test(v)) return 'Mật khẩu phải có ít nhất một chữ cái.'
  if (!HAS_DIGIT.test(v)) return 'Mật khẩu phải có ít nhất một chữ số.'
  return ''
}

/** Từng điều kiện mật khẩu để hiển thị dạng checklist. */
export function passwordChecks(value) {
  const v = value ?? ''
  return [
    {
      label: `Từ ${LIMITS.passwordMin} đến ${LIMITS.passwordMax} ký tự`,
      ok: v.length >= LIMITS.passwordMin && v.length <= LIMITS.passwordMax,
    },
    { label: 'Có ít nhất một chữ cái', ok: HAS_LETTER.test(v) },
    { label: 'Có ít nhất một chữ số', ok: HAS_DIGIT.test(v) },
  ]
}

export function validateConfirmPassword(password, confirm) {
  if (!confirm) return 'Vui lòng nhập lại mật khẩu.'
  return password === confirm ? '' : 'Mật khẩu xác nhận không khớp.'
}

export function validateFullName(value) {
  const v = (value ?? '').trim()
  if (!v) return 'Vui lòng nhập họ tên.'
  if (v.length < 2) return 'Họ tên phải có ít nhất 2 ký tự.'
  if (v.length > LIMITS.fullName) return `Họ tên tối đa ${LIMITS.fullName} ký tự.`
  return ''
}

/** Số điện thoại: tuỳ chọn (dùng cho trang hồ sơ PUT /me sau này). */
export function validatePhone(value) {
  const v = (value ?? '').trim()
  if (!v) return ''
  if (v.length > LIMITS.phone) return `Số điện thoại tối đa ${LIMITS.phone} ký tự.`
  if (!/^\+?[0-9 .-]{8,}$/.test(v)) return 'Số điện thoại không hợp lệ.'
  return ''
}

/** Bỏ khoảng trắng trong CCCD (cho phép người dùng gõ "0790 1234 5678"). */
export function normalizeIdentityNumber(value) {
  return (value ?? '').replace(/\s+/g, '')
}

/** CCCD: tuỳ chọn; nếu nhập phải đủ 12 chữ số. */
export function validateIdentityNumber(value) {
  const v = normalizeIdentityNumber(value)
  if (!v) return ''
  if (!/^\d{12}$/.test(v)) return 'CCCD phải gồm đúng 12 chữ số.'
  return ''
}

export function validateOtp(value) {
  const v = (value ?? '').trim()
  if (!v) return 'Vui lòng nhập mã xác thực.'
  if (!/^\d{4,8}$/.test(v)) return 'Mã xác thực chỉ gồm chữ số.'
  return ''
}

/** Ký tự được gõ vào ô mã 2FA: chữ số, chữ cái, dấu "-" (mã khôi phục dạng ABCDE-23456), viết hoa. */
export function normalizeTwoFactorCode(value) {
  return (value ?? '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32)
}

/** Mã 2FA theo BE: mã 6 chữ số, hoặc mã khôi phục (tối đa 32 ký tự, vd ABCDE-23456). */
export function validateTwoFactorCode(value) {
  const v = (value ?? '').trim()
  if (!v) return 'Vui lòng nhập mã xác thực.'
  if (/^\d+$/.test(v)) return v.length === 6 ? '' : 'Mã xác thực gồm 6 chữ số.'
  if (/^[A-Z0-9]+(-[A-Z0-9]+)+$/i.test(v) && v.length <= 32) return ''
  return 'Mã không hợp lệ. Nhập mã 6 chữ số hoặc mã khôi phục dạng ABCDE-23456.'
}

/** Dữ liệu gửi BE theo RegisterRequest { fullName, email, password }. */
export function toRegisterInput(form) {
  return {
    fullName: form.fullName.trim(),
    email: form.email.trim(),
    password: form.password,
  }
}

/** Chạy một bộ quy tắc { field: () => message } và trả về object lỗi (rỗng nếu hợp lệ). */
export function collectErrors(rules) {
  const errors = {}
  for (const [field, check] of Object.entries(rules)) {
    const msg = check()
    if (msg) errors[field] = msg
  }
  return errors
}
