// Presentation only: keep the API's enum values unchanged.
const STATUS_LABELS = {
  DRAFT: 'Bản nháp', ACTIVE: 'Đang hoạt động', ON_HOLD: 'Đóng băng · chờ xác minh', CLOSED: 'Đã đóng',
  PENDING: 'Chờ chấp nhận', ACCEPTED: 'Đã chấp nhận', DECLINED: 'Đã từ chối', REVOKED: 'Đã thu hồi', EXPIRED: 'Đã hết hạn',
  WAITING_FOR_EVIDENCE: 'Chờ chứng cứ', UNDER_REVIEW: 'Đang xác minh', MORE_EVIDENCE_REQUIRED: 'Cần bổ sung chứng cứ',
  APPROVED: 'Đã phê duyệt', REJECTED: 'Đã từ chối', IN_HANDOVER: 'Đang bàn giao', COMPLETED: 'Đã hoàn tất', CANCELLED: 'Đã hủy',
  GRACE_PERIOD: 'Đang trong ân hạn', VERIFICATION_REQUIRED: 'Cần xác minh', PAUSED: 'Dừng lịch', LOCKED: 'Đã khóa', RELEASED: 'Đã bàn giao', RECEIVED: 'Đã nhận',
  Pending_Executor: 'Chờ người thi hành', Additional_Info: 'Cần bổ sung thông tin', In_Progress: 'Đang bàn giao', Paused: 'Tạm dừng', Failure: 'Không thành công', Draft: 'Bản nháp', Active: 'Đang hoạt động', Removed: 'Đã gỡ',
  PendingAcceptance: 'Chờ nhận việc', Expired: 'Hết hạn', Pending: 'Chờ xác nhận', Revoked: 'Đã thu hồi', Accepted: 'Đã nhận việc',
  Pending_Legal: 'Chờ xác minh pháp lý', Approved: 'Đã phê duyệt',
  Rejected: 'Đã từ chối', Halted: 'Đã dừng', Completed: 'Đã hoàn tất',
  InProgress: 'Đang xử lý', Locked: 'Đã khóa', Suspended: 'Tạm ngưng',
  Success: 'Thành công', Failed: 'Không thành công',
  UnderHandover: 'Đang bàn giao', Released: 'Đã bàn giao', Closed: 'Đã đóng',
  Cancelled: 'Đã hủy', Declined: 'Đã từ chối', Replaced: 'Đã thay thế',
}

export const ownerStatusLabel = status => STATUS_LABELS[status] || 'Chưa xác định'
const ACTION_LABELS = { OpenPendingExecutor: 'Mở hồ sơ chờ người thi hành', OpenCollectingEvidence: 'Khởi tạo hồ sơ', ExecutorAccept: 'Người thi hành nhận việc', ExecutorDecline: 'Người thi hành từ chối', ExecutorTimeout: 'Hết hạn nhận việc', ExecutorTimeoutReassign: 'Hệ thống phân công lại sau hết hạn', SubmitForLegalReview: 'Nộp xác minh pháp lý', VerifierApprove: 'Phê duyệt pháp lý', VerifierReject: 'Từ chối pháp lý', VerifierRequestInfo: 'Yêu cầu bổ sung', ReleaseGrants: 'Cấp quyền bàn giao', CompleteHandover: 'Hoàn tất bàn giao', OwnerHalt: 'Chủ sở hữu dừng hồ sơ', AdminCancel: 'Quản trị viên hủy hồ sơ' }
const CASE_EVENTS = {
  OWNER_REPORT_ACTIVE: 'Chủ sở hữu báo còn hoạt động',
  OWNER_VERIFIED_CANCELLED: 'Đã xác minh chủ kho và hủy hồ sơ',
  MANUAL_REVIEW_REQUIRED: 'Chuyển xử lý thủ công',
  ExecutorDeclineReassign: 'Phân công lại sau khi người thi hành từ chối',
  AdminReassignExecutor: 'Quản trị viên phân công lại người thi hành',
  AdminReassignVerifier: 'Quản trị viên phân công lại người xác minh pháp lý',
}
export const ownerTimelineLabel = label => [ACTION_LABELS, CASE_EVENTS, STATUS_LABELS]
  .find(labels => Object.hasOwn(labels, label))?.[label] || 'Đã ghi nhận sự kiện hồ sơ'
