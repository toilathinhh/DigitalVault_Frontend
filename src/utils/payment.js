// Nhãn và định dạng cho gói dịch vụ & thanh toán.
export const hasPaymentNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
const MISSING = 'Chưa có dữ liệu'

/** 199000 → "199.000 ₫" */
export const formatVnd = (value) => {
  if (!hasPaymentNumber(value)) return MISSING
  const n = value
  if (!Number.isFinite(n)) return '—'
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n)
}

/** Dung lượng lớn tới GB (formatFileSize chỉ tới MB). */
export function formatStorage(bytes) {
  if (!hasPaymentNumber(bytes)) return MISSING
  const n = bytes
  if (!Number.isFinite(n) || n < 0) return '—'
  const units = [['TB', 1024 ** 4], ['GB', 1024 ** 3], ['MB', 1024 ** 2], ['KB', 1024]]
  for (const [label, size] of units) {
    if (n >= size) return `${(n / size).toFixed(n >= size * 10 ? 0 : 1).replace('.', ',')} ${label}`
  }
  return `${Math.round(n)} B`
}

export const formatDuration = (days) => {
  if (!hasPaymentNumber(days)) return MISSING
  const d = days
  if (!Number.isFinite(d) || d <= 0) return 'Không giới hạn thời gian'
  if (d % 365 === 0) return `${d / 365} năm`
  if (d % 30 === 0) return `${d / 30} tháng`
  return `${d} ngày`
}

/** % đã dùng (0–100), null khi dữ liệu thiếu hoặc chưa có giới hạn. */
export const usagePercent = (used, max) => {
  const u = Number(used)
  const m = Number(max)
  if (!hasPaymentNumber(used) || !hasPaymentNumber(max) || m <= 0) return null
  return Math.min(100, Math.round((u / m) * 100))
}

export const isFreePlan = plan => hasPaymentNumber(plan?.price) && plan.price === 0

export const PAYMENT_STATUS = Object.freeze({
  Pending: { label: 'Đang xử lý', tone: 'info' },
  Success: { label: 'Thành công', tone: 'success' },
  Failed: { label: 'Không thành công', tone: 'danger' },
})
export const paymentStatusMeta = (status) => PAYMENT_STATUS[status] ?? { label: 'Chưa xác định', tone: 'neutral' }

/** Chuyển trình duyệt sang địa chỉ ngoài (VNPay). Tách hàm để test thay thế được. */
export function redirectTo(url) {
  window.location.assign(url)
}
