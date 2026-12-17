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
  'Auth.EmailVerified': 'Xác minh email',
  'Auth.LockedOut': 'Khóa đăng nhập',
  'Auth.RefreshTokenReuseDetected': 'Phát hiện làm mới phiên đã dùng',
  'Auth.PasswordResetRequested': 'Yêu cầu đặt lại mật khẩu',
  'Auth.PasswordReset': 'Đặt lại mật khẩu',
  'Auth.PasswordChanged': 'Đổi mật khẩu',
  'Auth.PasswordSet': 'Thiết lập mật khẩu',
  'Auth.ReauthenticationFailed': 'Xác thực lại thất bại',
  'Auth.TwoFactorChallengeIssued': 'Yêu cầu xác thực hai bước',
  'Auth.TwoFactorFailed': 'Xác thực hai bước thất bại',
  'Auth.RecoveryCodeUsed': 'Dùng mã khôi phục',
  'Auth.TwoFactorEnabled': 'Bật xác thực hai bước',
  'Auth.TwoFactorDisabled': 'Tắt xác thực hai bước',
  'Auth.SessionRevoked': 'Thu hồi phiên đăng nhập',
  'Auth.GoogleLinked': 'Liên kết tài khoản Google',
  'Auth.PendingAccountCleared': 'Dọn tài khoản chờ xác minh',
  'User.ProfileUpdated': 'Cập nhật hồ sơ cá nhân',
  'Vault.Created': 'Tạo kho',
  'Vault.Updated': 'Cập nhật kho',
  'Vault.Deleted': 'Xóa kho',
  'Vault.Closed': 'Đóng kho',
  'Vault.InstructionsUpdated': 'Cập nhật hướng dẫn bàn giao kho',
  'Asset.Updated': 'Cập nhật tài sản',
  'Asset.Deleted': 'Xóa tài sản',
  'Asset.InstructionsUpdated': 'Cập nhật hướng dẫn bàn giao tài sản',
  'Asset.SecretViewed': 'Xem nội dung mật của tài sản',
  'AssetDocument.Uploaded': 'Tải lên tài liệu tài sản',
  'AssetDocument.Downloaded': 'Tải xuống tài liệu tài sản',
  'AssetDocument.Removed': 'Gỡ tài liệu tài sản',
  'Allocation.Created': 'Tạo phân bổ',
  'Allocation.Updated': 'Cập nhật phân bổ',
  'Allocation.Revoked': 'Thu hồi phân bổ',
  'ProofOfLife.SettingsUpdated': 'Cập nhật lịch duy trì kết nối',
  'ProofOfLife.CheckedIn': 'Xác nhận duy trì kết nối',
  'ProofOfLife.ConfigUpdated': 'Cập nhật cấu hình duy trì kết nối',
  'ProofOfLife.ReminderSent': 'Gửi nhắc duy trì kết nối',
  'ProofOfLife.Warning': 'Cảnh báo quá hạn duy trì kết nối',
  'ProofOfLife.Triggered': 'Kích hoạt quy trình do quá hạn xác nhận',
  'Executor.RandomAssigned': 'Tự động phân công người thi hành',
  'Executor.RandomAssignmentFailed': 'Không thể tự động phân công người thi hành',
  'Executor.Accepted': 'Người thi hành nhận nhiệm vụ',
  'Executor.Declined': 'Người thi hành từ chối nhiệm vụ',
  'Executor.Revoked': 'Thu hồi chỉ định người thi hành',
  'Executor.Reassigned': 'Phân công lại người thi hành',
  'Executor.TimedOut': 'Hết hạn phản hồi của người thi hành',
  'Invitation.Created': 'Tạo lời mời',
  'Invitation.Revoked': 'Thu hồi lời mời',
  'Invitation.Accepted': 'Chấp nhận lời mời',
  'Invitation.Declined': 'Từ chối lời mời',
  'Invitation.Expired': 'Lời mời hết hạn',
  'Handover.Opened': 'Mở hồ sơ bàn giao',
  'Handover.Accepted': 'Tiếp nhận hồ sơ bàn giao',
  'Handover.Declined': 'Từ chối tiếp nhận hồ sơ bàn giao',
  'Handover.DeathCertificateUploaded': 'Nộp giấy chứng tử',
  'Handover.DocumentUploaded': 'Tải lên tài liệu bàn giao',
  'Handover.DocumentDownloaded': 'Tải xuống tài liệu bàn giao',
  'Handover.MessageSent': 'Gửi tin nhắn trong hồ sơ',
  'Handover.MessagesViewed': 'Xem tin nhắn trong hồ sơ',
  'Handover.MessagesRead': 'Đọc tin nhắn trong hồ sơ',
  'Handover.Submitted': 'Nộp hồ sơ để xác minh pháp lý',
  'Handover.Released': 'Mở quyền bàn giao',
  'Handover.Completed': 'Hoàn tất bàn giao',
  'Handover.Halted': 'Dừng hồ sơ bàn giao',
  'Handover.Cancelled': 'Hủy hồ sơ bàn giao',
  'Legal.VerifierAssigned': 'Phân công người xác minh pháp lý',
  'Legal.VerifierAssignmentFailed': 'Không thể phân công người xác minh pháp lý',
  'Legal.VerifierReassigned': 'Phân công lại người xác minh pháp lý',
  'Legal.Approved': 'Phê duyệt pháp lý',
  'Legal.Rejected': 'Từ chối hồ sơ qua xác minh pháp lý',
  'Legal.AdditionalInfoRequested': 'Yêu cầu bổ sung thông tin',
  'Legal.Signed': 'Ký duyệt hồ sơ',
  'Legal.DetailViewed': 'Xem hồ sơ xác minh pháp lý',
  'Legal.DocumentsListed': 'Xem danh sách tài liệu xác minh',
  'Legal.DocumentSignatureVerified': 'Kiểm tra chữ ký tài liệu',
  'Beneficiary.GrantAccessed': 'Truy cập quyền tiếp nhận di sản',
  'Beneficiary.AssetViewed': 'Xem tài sản được hưởng',
  'Beneficiary.DocumentDownloaded': 'Tải tài liệu được hưởng',
  'Beneficiary.ReceiptConfirmed': 'Xác nhận tiếp nhận di sản',
  'Beneficiary.StepUpVerified': 'Xác thực bổ sung để tiếp nhận di sản',
  'Beneficiary.Removed': 'Gỡ người thụ hưởng',
  'Payment.Succeeded': 'Thanh toán thành công',
  'Payment.Failed': 'Thanh toán thất bại',
  'Admin.UserCreated': 'Tạo tài khoản người dùng',
  'Admin.PasswordResetRequested': 'Yêu cầu đặt lại mật khẩu người dùng',
  'Admin.RolesChanged': 'Cập nhật vai trò người dùng',
  'Admin.UserLocked': 'Khóa tài khoản người dùng',
  'Admin.UserUnlocked': 'Mở khóa tài khoản người dùng',
  'Admin.ProfessionalProfileUpdated': 'Cập nhật hồ sơ chuyên môn người dùng',
  'Admin.SettingChanged': 'Cập nhật cấu hình hệ thống',
  'Admin.CaseReassigned': 'Phân công lại hồ sơ bàn giao',
  'Admin.CaseCancelled': 'Hủy hồ sơ bàn giao',
  'Admin.SecurityAlertResolved': 'Xử lý cảnh báo bảo mật',
  'Admin.PlanCreated': 'Tạo gói dịch vụ',
  'Admin.PlanUpdated': 'Cập nhật gói dịch vụ',
  'Admin.PlanActivated': 'Kích hoạt gói dịch vụ',
  'Admin.PlanDeactivated': 'Ngừng kích hoạt gói dịch vụ',
  'Admin.SubscriptionGranted': 'Cấp gói đăng ký',
  'Admin.SubscriptionExtended': 'Gia hạn đăng ký',
  'Admin.SubscriptionCancelled': 'Hủy đăng ký',
  'Admin.VnPayChecked': 'Kiểm tra tích hợp VNPay',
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
  Invitation: 'Lời mời',
  ProofOfLife: 'Duy trì kết nối',
}

/** Động từ chung, để ghép "Tạo" + "kho" cho mã dạng `Entity.Verb` chưa có trong ACTIONS. */
const VERBS = {
  Created: 'Tạo', Updated: 'Cập nhật', Deleted: 'Xóa', Removed: 'Gỡ', Viewed: 'Xem', Downloaded: 'Tải về',
  Uploaded: 'Tải lên', Revoked: 'Thu hồi', Approved: 'Duyệt', Rejected: 'Từ chối', Locked: 'Khóa', Unlocked: 'Mở khóa',
  Confirmed: 'Xác nhận', Submitted: 'Gửi', Accepted: 'Tiếp nhận', Declined: 'Từ chối', Cancelled: 'Hủy', Completed: 'Hoàn tất',
}

export const auditEntityLabel = (type) => Object.hasOwn(ENTITIES, type) ? ENTITIES[type] : type ?? ''

/** `Payment.Created` → "Tạo giao dịch thanh toán". Mã lạ → giữ nguyên. */
export function auditActionLabel(code) {
  if (!code) return code ?? ''
  if (Object.hasOwn(ACTIONS, code)) return ACTIONS[code]
  const [entity, verb, ...rest] = String(code).split('.')
  if (rest.length === 0 && Object.hasOwn(ENTITIES, entity) && Object.hasOwn(VERBS, verb)) {
    return `${VERBS[verb]} ${ENTITIES[entity].toLocaleLowerCase('vi-VN')}`
  }
  return code
}

// The lecturer demo has its own audit codes. Keep this mapping at the point of display.
const OWNER_ACTIONS = {
  CREATE_VAULT: 'Tạo kho', UPDATE_VAULT: 'Cập nhật kho', REMOVE_VAULT: 'Gỡ kho',
  ACTIVATE: 'Kích hoạt kế hoạch', CREATE_ASSET: 'Tạo tài sản', UPDATE_ASSET: 'Cập nhật tài sản',
  REMOVE_ASSET: 'Gỡ tài sản', READ_SECRET: 'Xem nội dung mật của tài sản',
  UPDATE_INSTRUCTIONS: 'Cập nhật hướng dẫn bàn giao', SAVE_POLICY: 'Cập nhật lịch duy trì kết nối',
  CHECK_IN: 'Xác nhận duy trì kết nối', INVITE: 'Gửi lời mời', REVOKE_INVITATION: 'Thu hồi lời mời',
  ACCEPT_INVITATION: 'Chấp nhận lời mời', DECLINE_INVITATION: 'Từ chối lời mời',
  UPLOAD_DOCUMENT: 'Tải lên tài liệu', DOWNLOAD: 'Tải xuống tài liệu', DELETE_DOCUMENT: 'Gỡ tài liệu',
  ACCESS_DENIED: 'Truy cập bị từ chối', OWNER_REPORT_ACTIVE: 'Báo còn hoạt động',
  OWNER_VERIFIED_CANCELLED: 'Xác minh chủ kho và hủy hồ sơ', MANUAL_REVIEW_REQUIRED: 'Chuyển xử lý thủ công',
  WAITING_FOR_EVIDENCE: 'Chuyển sang chờ chứng cứ', UNDER_REVIEW: 'Gửi xác minh',
  MORE_EVIDENCE_REQUIRED: 'Yêu cầu bổ sung chứng cứ', APPROVED: 'Phê duyệt hồ sơ',
  REJECTED: 'Từ chối hồ sơ', IN_HANDOVER: 'Bắt đầu bàn giao', COMPLETED: 'Hoàn tất bàn giao',
}

export function ownerAuditActionLabel(code) {
  if (typeof code !== 'string' || !code.trim()) return 'Chưa có thông tin'
  if (Object.hasOwn(OWNER_ACTIONS, code)) return OWNER_ACTIONS[code]
  return Object.hasOwn(ACTIONS, code) ? ACTIONS[code] : 'Hoạt động chưa được phân loại'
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
