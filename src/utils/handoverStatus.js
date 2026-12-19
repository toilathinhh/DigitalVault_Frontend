// Trạng thái hồ sơ bàn giao & phân công Executor (giá trị đúng như BE /api/v1 trả, có dấu gạch dưới).
// Hồ sơ theo swagger (OwnerHandoverCaseDto.status): Pending_Executor, Draft, Pending_Legal, Additional_Info, Approved,
// In_Progress, Completed, Rejected, Declined, Cancelled. KHÔNG có `Released` (đó là trạng thái của kho) — gửi Status=Released → 400.
// Để riêng ở đây (không sửa statusMeta.js dùng chung) — StatusBadge nhận label/tone truyền vào.

export const CASE_STATUS = Object.freeze({
  Pending_Executor: { label: 'Chờ bạn tiếp nhận', tone: 'warning' },
  Draft: { label: 'Bản nháp', tone: 'neutral' },
  Pending_Legal: { label: 'Chờ thẩm định', tone: 'info' },
  Additional_Info: { label: 'Cần bổ sung', tone: 'warning' },
  Rejected: { label: 'Bị từ chối', tone: 'danger' },
  Approved: { label: 'Đã duyệt pháp lý', tone: 'success' },
  In_Progress: { label: 'Đang bàn giao', tone: 'info' },
  Completed: { label: 'Hoàn tất', tone: 'success' },
  Declined: { label: 'Đã từ chối tiếp nhận', tone: 'neutral' },
  Cancelled: { label: 'Đã hủy', tone: 'neutral' },
})

export const ASSIGNMENT_STATUS = Object.freeze({
  Pending: { label: 'Chờ bạn phản hồi', tone: 'warning' },
  Active: { label: 'Đang phụ trách', tone: 'success' },
  Declined: { label: 'Đã từ chối', tone: 'neutral' },
  Revoked: { label: 'Đã bị thu hồi', tone: 'neutral' },
  Expired: { label: 'Quá hạn phản hồi', tone: 'neutral' },
  Ended: { label: 'Đã kết thúc', tone: 'neutral' },
  Completed: { label: 'Đã hoàn tất bàn giao', tone: 'success' }, // BE thật trả khi hồ sơ của kho hoàn tất
})

const fallback = (status) => ({ label: status ? String(status) : 'Không xác định', tone: 'neutral' })
export const caseStatusMeta = (status) => CASE_STATUS[status] ?? fallback(status)
export const assignmentStatusMeta = (status) => ASSIGNMENT_STATUS[status] ?? fallback(status)

/** The beneficiary inheritance DTO has grant status only. Read case status from its history. */
export function caseStatusFromTimeline(timeline) {
  return [...timeline].sort((a, b) =>
    Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.historyId - a.historyId,
  )[0]?.toStatus ?? null
}

/** Nhóm trạng thái theo từng mục menu của cổng Executor. */
export const CASE_GROUPS = Object.freeze({
  orders: ['Pending_Executor', 'Draft'],
  pending: ['Pending_Legal', 'Additional_Info', 'Rejected'],
  approved: ['Approved'],
  'in-progress': ['In_Progress'],
  history: ['Completed', 'Cancelled', 'Declined'],
})

/**
 * Kết quả một vòng thẩm định (`status` của review, `verificationStatus`, `decision` ở lịch sử Legal).
 * TODO(BE): swagger để chuỗi tự do — đang đoán Pending / Approved / Rejected / Additional_Info.
 */
export const REVIEW_STATUS = Object.freeze({
  Pending: { label: 'Đang chờ', tone: 'info' },
  Approved: { label: 'Đã duyệt', tone: 'success' },
  Rejected: { label: 'Từ chối', tone: 'danger' },
  Additional_Info: { label: 'Yêu cầu bổ sung', tone: 'warning' },
})
export const reviewStatusMeta = (status) => REVIEW_STATUS[status] ?? fallback(status)

/** Nhóm trạng thái theo từng mục menu của cổng Người thẩm định. */
export const LEGAL_CASE_GROUPS = Object.freeze({
  pending: ['Pending_Legal'],
  'additional-requests': ['Additional_Info'],
  rejected: ['Rejected'],
  // Đã duyệt: gồm cả hồ sơ đang bàn giao / đã xong để người thẩm định vẫn mở lại và trao đổi.
  approved: ['Approved', 'In_Progress', 'Completed'],
})
export function legalGroupForStatus(status) {
  return Object.entries(LEGAL_CASE_GROUPS).find(([, list]) => list.includes(status))?.[0] ?? 'pending'
}

/** Nhận xét của người thẩm định: tối đa (FE), bắt buộc khi từ chối / yêu cầu bổ sung. */
export const DECISION_COMMENT_MAX = 2000
export function validateDecisionComment(value, { required }) {
  const v = (value ?? '').trim()
  if (required && !v) return 'Vui lòng nhập nhận xét cho người thi hành.'
  if (v.length > DECISION_COMMENT_MAX) return `Nhận xét tối đa ${DECISION_COMMENT_MAX} ký tự.`
  return ''
}

/** Mục menu chứa trạng thái (để nút "Quay lại" ở trang chi tiết về đúng danh sách). */
export function groupForStatus(status) {
  return Object.entries(CASE_GROUPS).find(([, list]) => list.includes(status))?.[0] ?? 'orders'
}

// ---- Thao tác Executor được phép theo trạng thái (BE luôn kiểm tra lại) ----
export const canRespondToCase = (status) => status === 'Pending_Executor'
/** Nộp giấy tờ & gửi thẩm định: bản nháp, hoặc khi người thẩm định trả về. */
export const canEditEvidence = (status) => ['Draft', 'Additional_Info', 'Rejected'].includes(status)
export const canSubmitCase = canEditEvidence
/** Pháp lý đã duyệt → người thi hành bấm "Bắt đầu bàn giao" (POST …/release) để mở quyền cho người thụ hưởng. */
export const canReleaseCase = (status) => status === 'Approved'
/** Trạng thái đang bàn giao. Người thi hành được phân công hoàn tất qua API Executor. */
export const isHandoverOpen = (status) => status === 'In_Progress'
const RECEIVED = ['Received', 'Completed']
/** Đếm người thụ hưởng đã xác nhận nhận tài sản (mỗi phân bổ tài sản tính một lượt). */
export function receiptProgress(assets) {
  const all = (assets ?? []).flatMap((a) => a.beneficiaries ?? a.allocations ?? [])
  return { received: all.filter((b) => RECEIVED.includes(b.status)).length, total: all.length }
}

/**
 * Trao đổi Người thi hành ↔ Người thẩm định trong suốt quá trình bàn giao. BE khóa gửi tin (409
 * CONVERSATION_READ_ONLY) khi hồ sơ đã kết thúc: Completed, Rejected, Declined, Cancelled. Xem lại thì luôn được.
 * Bản nháp / chờ tiếp nhận: chưa có người thẩm định nên FE cũng chưa mở.
 */
export const CHAT_OPEN_STATUSES = Object.freeze(['Pending_Legal', 'Additional_Info', 'Approved', 'In_Progress'])
export const canChatOnCase = (status) => CHAT_OPEN_STATUSES.includes(status)
/** Câu giải thích khi khung chat chỉ cho xem. */
export const chatClosedReason = (status) => {
  if (['Draft', 'Pending_Executor'].includes(status)) return 'Trao đổi sẽ mở khi hồ sơ được gửi thẩm định.'
  if (status === 'Rejected') return 'Hồ sơ bị từ chối nên tạm khóa trao đổi. Trao đổi mở lại khi hồ sơ được gửi thẩm định lại.'
  return 'Hồ sơ đã kết thúc nên không gửi thêm tin nhắn. Bạn vẫn xem lại được tin nhắn cũ.'
}
/** Giới hạn độ dài tin nhắn phía FE (BE chưa ghi trong swagger, BE kiểm tra lại). */
export const CONVERSATION_MESSAGE_MAX = 2000

export const canRespondToAssignment = (status) => status === 'Pending'
export const canCreateCaseFromAssignment = (status) => status === 'Active'

/**
 * Loại giấy tờ khi nộp ở /documents. Swagger để `DocumentType` là chuỗi tự do, chưa có danh sách giá trị.
 * TODO(BE): xác nhận danh sách giá trị hợp lệ; giấy chứng tử dùng API riêng /death-certificate.
 */
export const DOCUMENT_TYPES = Object.freeze([
  { value: 'SupportingEvidence', label: 'Bằng chứng bổ sung' },
  { value: 'AdditionalInformation', label: 'Thông tin bổ sung' },
])

const DOCUMENT_LABELS = { DeathCertificate: 'Giấy chứng tử', ...Object.fromEntries(DOCUMENT_TYPES.map((t) => [t.value, t.label])) }
export const documentTypeLabel = (type) => DOCUMENT_LABELS[type] ?? type ?? '—'

/**
 * Nhãn tiếng Việt cho hành động trong dòng thời gian. Tên hành động THẬT của BE (đã thấy khi thử BE thật,
 * khớp danh sách trong pages/owner/labels.js) + vài tên cũ mà mock đang dùng. Chưa biết → giữ nguyên.
 */
const ACTION_LABELS = {
  OpenPendingExecutor: 'Mở hồ sơ, chờ người thi hành',
  OpenCollectingEvidence: 'Mở hồ sơ, thu thập giấy tờ',
  ExecutorAccept: 'Tiếp nhận hồ sơ',
  ExecutorDecline: 'Từ chối tiếp nhận',
  ExecutorTimeout: 'Hết hạn tiếp nhận',
  ExecutorTimeoutReassign: 'Hệ thống giao lại người thi hành',
  SubmitForLegalReview: 'Gửi thẩm định',
  VerifierApprove: 'Duyệt pháp lý',
  VerifierReject: 'Từ chối hồ sơ',
  VerifierRequestInfo: 'Yêu cầu bổ sung',
  ReleaseGrants: 'Mở quyền bàn giao cho người thụ hưởng',
  CompleteHandover: 'Hoàn tất bàn giao',
  OwnerHalt: 'Chủ sở hữu dừng hồ sơ',
  AdminCancel: 'Quản trị viên hủy hồ sơ',
  Created: 'Tạo hồ sơ',
  Accepted: 'Tiếp nhận hồ sơ',
  Declined: 'Từ chối tiếp nhận',
  DocumentUploaded: 'Nộp giấy tờ',
  Submitted: 'Gửi thẩm định',
  Approved: 'Duyệt pháp lý',
  Rejected: 'Từ chối hồ sơ',
  AdditionalInfoRequested: 'Yêu cầu bổ sung',
  Released: 'Mở bàn giao',
  Completed: 'Hoàn tất bàn giao',
  Cancelled: 'Hủy hồ sơ',
}
export const timelineActionLabel = (action) => ACTION_LABELS[action] ?? action ?? '—'

const ROLE_LABELS = {
  Owner: 'Chủ sở hữu', Executor: 'Người thi hành', LegalVerifier: 'Người thẩm định', Beneficiary: 'Người thụ hưởng', Admin: 'Quản trị viên', System: 'Hệ thống',
}
export const actorRoleLabel = (role) => ROLE_LABELS[role] ?? role ?? ''

/** Ghi chú gửi thẩm định: giới hạn hợp lý phía FE (BE kiểm tra lại). */
export const SUBMIT_NOTE_MAX = 2000
/** Lý do từ chối: bắt buộc, tối đa 1000 ký tự. */
export const DECLINE_REASON_MAX = 1000

export function validateDeclineReason(value) {
  const v = (value ?? '').trim()
  if (!v) return 'Vui lòng nhập lý do từ chối.'
  if (v.length > DECLINE_REASON_MAX) return `Lý do tối đa ${DECLINE_REASON_MAX} ký tự.`
  return ''
}

/** Trạng thái điểm danh của chủ sở hữu (`ownerProofOfLifeStatus`). */
export const PROOF_OF_LIFE_STATUS = Object.freeze({
  Active: { label: 'Đang duy trì', tone: 'success' },
  Warning: { label: 'Cảnh báo', tone: 'warning' },
  Triggered: { label: 'Đã kích hoạt', tone: 'danger' },
  Paused: { label: 'Tạm dừng', tone: 'neutral' },
})
export const proofOfLifeStatusMeta = (status) => PROOF_OF_LIFE_STATUS[status] ?? fallback(status)
