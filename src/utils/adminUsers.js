// Nhãn và quy tắc cho trang quản trị người dùng.
import { ROLE_INFO } from './roleRoutes'

export const ADMIN_ROLES = Object.freeze(['Owner', 'Executor', 'LegalVerifier', 'Beneficiary', 'Admin'])
/**
 * Vai trò quản trị viên được TẠO tài khoản (BE: "Role must be Executor, LegalVerifier, or Admin").
 * Chủ sở hữu tự đăng ký; người thụ hưởng là tài khoản đã đăng ký được chủ sở hữu phân bổ.
 */
export const CREATABLE_ROLES = Object.freeze(['Executor', 'LegalVerifier', 'Admin'])
export const roleLabel = (role) => ROLE_INFO[role]?.label ?? role

/** Người thi hành và người thẩm định có hồ sơ chuyên môn (số hồ sơ tối đa, giấy phép…). */
export const PROFESSIONAL_ROLES = Object.freeze(['Executor', 'LegalVerifier'])
export const hasProfessionalRole = (roles) => (roles ?? []).some((r) => PROFESSIONAL_ROLES.includes(r))

// TODO(BE): swagger để `status` là chuỗi tự do — đang đoán Active / Locked / Disabled.
export const USER_STATUS = Object.freeze({
  Active: { label: 'Đang hoạt động', tone: 'success' },
  Locked: { label: 'Đã khóa', tone: 'danger' },
  Disabled: { label: 'Đã vô hiệu hóa', tone: 'neutral' },
})
export const userStatusMeta = (status) => USER_STATUS[status] ?? { label: status ?? 'Không xác định', tone: 'neutral' }

export const LOCK_REASON_MAX = 500
export const validateLockReason = (value) => {
  const v = (value ?? '').trim()
  if (!v) return 'Vui lòng nhập lý do khóa tài khoản.'
  if (v.length > LOCK_REASON_MAX) return `Lý do tối đa ${LOCK_REASON_MAX} ký tự.`
  return ''
}

export const EMPTY_PROFILE = Object.freeze({ maxActiveCases: 5, isAcceptingCases: true, licenseNumber: '', organization: '' })

export function validateMaxCases(value) {
  const n = Number(value)
  if (String(value).trim() === '' || !Number.isInteger(n) || n < 0 || n > 1000) return 'Nhập số nguyên từ 0 đến 1000.'
  return ''
}

/** Dữ liệu form → body UpdateProfessionalProfileRequest. */
export const toProfileInput = (form) => ({
  maxActiveCases: Number(form.maxActiveCases),
  isAcceptingCases: Boolean(form.isAcceptingCases),
  licenseNumber: form.licenseNumber?.trim() || null,
  organization: form.organization?.trim() || null,
})
