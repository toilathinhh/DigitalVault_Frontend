// Nhãn và định dạng cho gói dịch vụ & thanh toán.

/** 199000 → "199.000 ₫" */
export const formatVnd = (value) => {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n)
}

/** Dung lượng lớn tới GB (formatFileSize chỉ tới MB). */
export function formatStorage(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return '—'
  const units = [['TB', 1024 ** 4], ['GB', 1024 ** 3], ['MB', 1024 ** 2], ['KB', 1024]]
  for (const [label, size] of units) {
    if (n >= size) return `${(n / size).toFixed(n >= size * 10 ? 0 : 1).replace('.', ',')} ${label}`
  }
  return `${Math.round(n)} B`
}

export const formatDuration = (days) => {
  const d = Number(days)
  if (!Number.isFinite(d) || d <= 0) return 'Không giới hạn thời gian'
  if (d % 365 === 0) return `${d / 365} năm`
  if (d % 30 === 0) return `${d / 30} tháng`
  return `${d} ngày`
}

/** % đã dùng (0–100), 0 khi chưa có giới hạn. */
export const usagePercent = (used, max) => {
  const u = Number(used)
  const m = Number(max)
  if (!Number.isFinite(u) || !Number.isFinite(m) || m <= 0) return 0
  return Math.min(100, Math.round((u / m) * 100))
}

export const isFreePlan = (plan) => !(Number(plan?.price) > 0)

export const PAYMENT_STATUS = Object.freeze({
  Pending: { label: 'Đang xử lý', tone: 'info' },
  Success: { label: 'Thành công', tone: 'success' },
  Failed: { label: 'Không thành công', tone: 'danger' },
})
export const paymentStatusMeta = (status) => PAYMENT_STATUS[status] ?? { label: status ?? 'Không xác định', tone: 'neutral' }

/** Chuyển trình duyệt sang địa chỉ ngoài (VNPay). Tách hàm để test thay thế được. */
export function redirectTo(url) {
  window.location.assign(url)
}
