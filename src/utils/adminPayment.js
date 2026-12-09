// Nhãn + kiểm tra dữ liệu nhập cho Admin quản lý gói, giao dịch, đăng ký (BE /admin/subscription-plans, /payments, /subscriptions).
const GB = 1024 ** 3

export const SUBSCRIPTION_STATUS = Object.freeze({
  Active: { label: 'Đang hiệu lực', tone: 'success' },
  Expired: { label: 'Đã hết hạn', tone: 'neutral' },
  Cancelled: { label: 'Đã hủy', tone: 'danger' },
})
export const subscriptionStatusMeta = (s) => SUBSCRIPTION_STATUS[s] ?? { label: s ?? 'Không xác định', tone: 'neutral' }

export const SUBSCRIPTION_SOURCE = Object.freeze({ Payment: 'Thanh toán VNPay', AdminGrant: 'Admin tặng' })
export const subscriptionSourceLabel = (s) => SUBSCRIPTION_SOURCE[s] ?? s ?? '—'

export const bytesToGb = (bytes) => {
  const n = Number(bytes) / GB
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : ''
}
export const gbToBytes = (gb) => Math.round(Number(gb) * GB)

const isInt = (v) => /^\d+$/.test(String(v).trim())
const isNum = (v) => /^\d+(\.\d+)?$/.test(String(v).trim())

/**
 * Kiểm tra form gói. `form` toàn chuỗi (từ ô nhập). Gói miễn phí: giá và thời hạn do BE cố định → không kiểm.
 * @returns {Record<string,string>} lỗi theo trường (rỗng = hợp lệ)
 */
export function validatePlanForm(form, { isFree = false } = {}) {
  const errors = {}
  const name = (form.name ?? '').trim()
  if (!name) errors.name = 'Vui lòng nhập tên gói.'
  else if (name.length > 100) errors.name = 'Tên gói tối đa 100 ký tự.'
  if (!isFree) {
    if (!isInt(form.price)) errors.price = 'Giá phải là số nguyên không âm (VNĐ).'
    if (isInt(form.price) && Number(form.price) > 0 && !(isInt(form.durationDays) && Number(form.durationDays) > 0)) {
      errors.durationDays = 'Gói có phí cần thời hạn lớn hơn 0 ngày.'
    } else if (form.durationDays !== '' && !isInt(form.durationDays)) {
      errors.durationDays = 'Thời hạn là số ngày nguyên không âm.'
    }
  }
  if (!(isInt(form.maxVaults) && Number(form.maxVaults) >= 1)) errors.maxVaults = 'Số kho tối thiểu là 1.'
  if (!(isNum(form.maxStorageGb) && Number(form.maxStorageGb) > 0)) errors.maxStorageGb = 'Dung lượng phải lớn hơn 0 GB.'
  return errors
}

export const planFormToBody = (form, { isFree = false } = {}) => ({
  name: form.name.trim(),
  price: isFree ? 0 : Number(form.price),
  durationDays: isFree ? 0 : Number(form.durationDays || 0),
  maxVaults: Number(form.maxVaults),
  maxStorageBytes: gbToBytes(form.maxStorageGb),
})

export const planToForm = (plan) => ({
  name: plan?.name ?? '',
  price: plan ? String(plan.price) : '',
  durationDays: plan ? String(plan.durationDays) : '30',
  maxVaults: plan ? String(plan.maxVaults) : '',
  maxStorageGb: plan ? bytesToGb(plan.maxStorageBytes) : '',
  isActive: plan?.isActive ?? true,
})

/** Lý do (nhật ký kiểm toán): bắt buộc, tối đa 500 ký tự. */
export function validateReason(value) {
  const v = (value ?? '').trim()
  if (!v) return 'Vui lòng nhập lý do.'
  if (v.length > 500) return 'Lý do tối đa 500 ký tự.'
  return ''
}

/** Số ngày 1..3650; `optional` cho phép bỏ trống (dùng thời hạn mặc định của gói). */
export function validateDays(value, { optional = false } = {}) {
  const v = String(value ?? '').trim()
  if (!v) return optional ? '' : 'Vui lòng nhập số ngày.'
  if (!isInt(v) || Number(v) < 1 || Number(v) > 3650) return 'Số ngày phải từ 1 đến 3650.'
  return ''
}

/** Ô ngày (yyyy-mm-dd) → ISO đầu / cuối ngày theo giờ máy; trống → undefined. */
export const dayStartIso = (d) => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined)
export const dayEndIso = (d) => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined)
