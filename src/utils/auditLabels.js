// Nhãn tiếng Việt cho nhật ký hoạt động / kiểm toán. BE chỉ trả mã (`Payment.Created`, `User`…), không có tên hiển thị.
// Dùng chung cho: nhật ký của Chủ sở hữu, trang Tài khoản (nhật ký cá nhân) và nhật ký kiểm toán của Admin.
// Mã chưa có ở đây thì giữ NGUYÊN mã (không bao giờ ẩn thông tin). TODO(BE): trả thêm tên hiển thị / danh sách mã đầy đủ.

/** Hành động đã gặp trên BE thật (đủ nghĩa, ưu tiên hơn cách ghép bên dưới). */
const ACTIONS = {
  'Auth.LoginSucceeded': 'Đăng nhập thành công',
  'Auth.LoginFailed': 'Đăng nhập thất bại',
  'Auth.LoggedOut': 'Đăng xuất',
  'Auth.Registered': 'Đăng ký tài khoản',
  'Auth.TwoFactorSetupStarted': 'Bắt đầu thiết lập xác thực hai bước',
  'Payment.Created': 'Tạo giao dịch thanh toán',
  'Asset.Created': 'Tạo tài sản',
  'ProofOfLife.Confirmed': 'Xác nhận còn sống',
  'Executor.Nominated': 'Chỉ định người thi hành',
  'Admin.IntegrationChecked': 'Kiểm tra dịch vụ tích hợp',
  'Admin.UserUpdated': 'Sửa thông tin tài khoản',
  'Admin.UserDeleted': 'Xóa tài khoản',
}

/** Loại đối tượng (entityType) → tên tiếng Việt. */
const ENTITIES = {
  User: 'Tài khoản',
  Asset: 'Tài sản',
  Vault: 'Kho',
  Document: 'Tài liệu',
  Allocation: 'Phân bổ',
  Beneficiary: 'Người thụ hưởng',
  Executor: 'Người thi hành',
  ExecutorAssignment: 'Phân công người thi hành',
  HandoverCase: 'Hồ sơ bàn giao',
  PaymentTransaction: 'Giao dịch thanh toán',
  Payment: 'Thanh toán',
  Subscription: 'Gói dịch vụ',
  SubscriptionPlan: 'Gói dịch vụ',
  IntegrationSetting: 'Dịch vụ tích hợp',
  SecurityAlert: 'Cảnh báo bảo mật',
  Session: 'Phiên đăng nhập',
  Notification: 'Thông báo',
  ProofOfLife: 'Điểm danh sự sống',
}

/** Động từ chung, để ghép "Tạo" + "kho" cho mã dạng `Entity.Verb` chưa có trong ACTIONS. */
const VERBS = {
  Created: 'Tạo', Updated: 'Cập nhật', Deleted: 'Xóa', Removed: 'Gỡ', Viewed: 'Xem', Downloaded: 'Tải về',
  Uploaded: 'Tải lên', Revoked: 'Thu hồi', Approved: 'Duyệt', Rejected: 'Từ chối', Locked: 'Khóa', Unlocked: 'Mở khóa',
  Confirmed: 'Xác nhận', Submitted: 'Gửi', Accepted: 'Tiếp nhận', Declined: 'Từ chối', Cancelled: 'Hủy', Completed: 'Hoàn tất',
}

export const auditEntityLabel = (type) => ENTITIES[type] ?? type ?? ''

/** `Payment.Created` → "Tạo giao dịch thanh toán". Mã lạ → giữ nguyên. */
export function auditActionLabel(code) {
  if (!code) return code ?? ''
  if (ACTIONS[code]) return ACTIONS[code]
  const [entity, verb, ...rest] = String(code).split('.')
  if (entity && verb && rest.length === 0 && ENTITIES[entity] && VERBS[verb]) {
    return `${VERBS[verb]} ${ENTITIES[entity].toLocaleLowerCase('vi-VN')}`
  }
  return code
}

/**
 * Đối tượng của dòng nhật ký: `entityName` (BE trả, có thể null) → "Loại #id" bằng tiếng Việt → null nếu không gắn bản ghi.
 * @param {{ entityName?: string|null, entityType?: string|null, entityId?: number|string|null }} row
 */
export function auditTarget({ entityName, entityType, entityId }) {
  if (entityName) return entityName
  if (!entityType && (entityId == null || entityId === '')) return null
  const label = auditEntityLabel(entityType)
  return entityId != null && entityId !== '' ? `${label} #${entityId}`.trim() : label
}
