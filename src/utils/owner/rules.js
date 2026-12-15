// Percentages are integer hundredths in the UI; the server remains authoritative.
export function parsePercentage(value) {
  const text = String(value ?? '').trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  const points = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return points > 0 && points <= 10000 ? points : null
}
export const canEditVault = (status) => ['Draft', 'Active', 'DRAFT', 'ACTIVE'].includes(status)
export const canEditAsset = (vaultStatus, assetStatus) => canEditVault(vaultStatus) && assetStatus === 'Active'
export function validateLifeSettings(intervalDays, graceDays) {
  if (!Number.isInteger(intervalDays) || intervalDays < 7 || intervalDays > 60) return 'Chu kỳ kiểm tra phải từ 7 đến 60 ngày.'
  if (!Number.isInteger(graceDays) || graceDays < 3 || graceDays > 30) return 'Thời gian chờ phải từ 3 đến 30 ngày.'
  return ''
}
export const percentLabel = (points) => `${(points / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`
export const dateLabel = (value) => value && Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value)) : 'Chưa có dữ liệu'
export function validateDocument(file) {
  if (!file) return 'Vui lòng chọn tài liệu.'
  const types = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
  const extension = file.name.split('.').pop().toLowerCase()
  if (!types[extension] || file.type !== types[extension]) return 'Không hỗ trợ định dạng này. Chọn PDF, PNG hoặc JPG với loại nội dung phù hợp.'
  if (file.size <= 0) return 'File đang trống.'
  if (file.size > 5 * 1024 * 1024) return 'Tài liệu không được vượt 5 MB.'
  return ''
}
export const CATEGORY_LABELS = { BankAccount: 'Tài khoản ngân hàng', Cryptocurrency: 'Ví tài sản số', EmailAccount: 'Tài khoản email', SocialMedia: 'Tài khoản mạng xã hội', CloudStorage: 'Lưu trữ đám mây', Credential: 'Thông tin truy cập', Document: 'Tài liệu số', Other: 'Tài sản khác' }
