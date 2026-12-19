// Dữ liệu giả cổng Người thi hành (phân công kho + hồ sơ bàn giao) theo DTO swagger /api/v1.
// Tách khỏi mocks/db.js để không đụng dữ liệu dùng chung. Người dùng tham chiếu id trong db.js:
// 1 owner@ (Owner) · 2 executor@ (Executor) · 4 beneficiary@ · 6 multi@ (Owner + Executor).
const STORAGE_KEY = 'aeterna.mock.executor'
// 3: thêm vòng duyệt cho hồ sơ 506/507 + hồ sơ bị từ chối 520 (dùng chung cho mock Legal).
// 2: thêm tin nhắn trao đổi (conversation) Người thi hành ↔ Người thẩm định.
const VERSION = 3

const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString()
const hoursLater = (h) => new Date(Date.now() + h * 3600000).toISOString()
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const OWNER = { ownerId: 1, ownerName: 'Nguyễn Văn Chủ' }
const EXECUTOR = { executorId: 2, executorName: 'Trần Thi Hành' }
const LEGAL = { senderId: 3, senderName: 'Lê Thẩm Định', senderRole: 'LegalVerifier' }
const EXEC_SENDER = { senderId: 2, senderName: EXECUTOR.executorName, senderRole: 'Executor' }

function assets(vaultName) {
  return [
    {
      assetId: 101, assetName: `Tài khoản ngân hàng (${vaultName})`, assetType: 'BankAccount', description: 'Tài khoản tiết kiệm chính',
      status: 'Active', handoverInstructions: 'Liên hệ chi nhánh kèm biên bản bàn giao.',
      beneficiaries: [
        { assignmentId: 9001, beneficiaryId: 4, beneficiaryName: 'Phạm Thụ Hưởng', allocation: 60, handoverId: null, status: 'Pending' },
        { assignmentId: 9002, beneficiaryId: 7, beneficiaryName: 'Nguyễn Minh Anh', allocation: 40, handoverId: null, status: 'Pending' },
      ],
    },
    {
      assetId: 102, assetName: 'Ví tiền điện tử', assetType: 'Cryptocurrency', description: null,
      status: 'Active', handoverInstructions: null,
      beneficiaries: [{ assignmentId: 9003, beneficiaryId: 4, beneficiaryName: 'Phạm Thụ Hưởng', allocation: 100, handoverId: null, status: 'Pending' }],
    },
  ]
}

function doc(documentId, caseId, documentType, fileName, createdAt, reviewRound = 1) {
  return {
    documentId, caseId, documentType, status: 'Active', fileName, contentType: 'application/pdf',
    sha256: `${String(documentId).padStart(4, '0')}`.repeat(16), sizeBytes: 182340, reviewRound, uploadedBy: 2, createdAt,
  }
}

function makeCase(n, vaultId, vaultName, status, extra = {}) {
  const caseId = 500 + n
  const initiatedAt = hoursAgo(200 - n * 10)
  return {
    caseId, caseNumber: `HS-2026-${String(n).padStart(3, '0')}`, vaultId, vaultName, vaultDescription: `Kho "${vaultName}" của chủ sở hữu`,
    ...OWNER, ...EXECUTOR, requestType: 'OwnerDeceased', status, vaultHandoverInstructions: 'Ưu tiên bàn giao tài khoản ngân hàng trước.',
    initiatedAt, executorAcceptDeadline: null, submittedAt: null, releasedAt: null, completedAt: null,
    declinedAt: null, declineReason: null, cancelledAt: null, cancelReason: null,
    ownerLastProofOfLifeAt: null, ownerProofOfLifeDueAt: null, ownerProofOfLifeStatus: null, ownerProofOfLifeOverdueDays: null,
    version: uuid(caseId), assets: assets(vaultName), documents: [], reviews: [],
    timeline: [{ historyId: caseId * 10, fromStatus: null, toStatus: 'Draft', action: 'Created', actorRole: 'Executor', actorName: EXECUTOR.executorName, reason: null, occurredAt: initiatedAt }],
    ...extra,
  }
}

function seed() {
  const cases = [
    makeCase(1, 12, 'Kho giấy tờ quan trọng', 'Pending_Executor', {
      executorAcceptDeadline: hoursLater(48),
      timeline: [{ historyId: 5010, fromStatus: null, toStatus: 'Pending_Executor', action: 'Created', actorRole: 'Owner', actorName: OWNER.ownerName, reason: null, occurredAt: hoursAgo(190) }],
    }),
    makeCase(2, 15, 'Kho tài chính gia đình', 'Draft'),
    makeCase(3, 16, 'Kho đầu tư', 'Pending_Legal', {
      submittedAt: hoursAgo(20),
      documents: [doc(801, 503, 'DeathCertificate', 'giay-chung-tu.pdf', hoursAgo(30))],
      reviews: [{ verificationId: 701, round: 1, status: 'Pending', assignmentMethod: 'Auto', submissionNote: 'Đã đủ giấy chứng tử bản sao có chứng thực.', comment: null, submittedAt: hoursAgo(20), reviewedAt: null }],
    }),
    makeCase(4, 17, 'Kho mạng xã hội', 'Additional_Info', {
      ownerLastProofOfLifeAt: hoursAgo(40 * 24), ownerProofOfLifeDueAt: hoursAgo(10 * 24), ownerProofOfLifeStatus: 'Triggered', ownerProofOfLifeOverdueDays: 10,
      submittedAt: hoursAgo(60),
      documents: [doc(802, 504, 'DeathCertificate', 'chung-tu-mo.pdf', hoursAgo(70))],
      reviews: [{ verificationId: 702, round: 1, status: 'Additional_Info', assignmentMethod: 'Auto', submissionNote: null, comment: 'Bản quét giấy chứng tử bị mờ, vui lòng nộp bản rõ nét hơn.', submittedAt: hoursAgo(60), reviewedAt: hoursAgo(40) }],
    }),
    makeCase(5, 18, 'Kho bất động sản số', 'Approved', {
      submittedAt: hoursAgo(90), releasedAt: null,
      documents: [doc(803, 505, 'DeathCertificate', 'giay-chung-tu-5.pdf', hoursAgo(100))],
      reviews: [{ verificationId: 703, round: 1, status: 'Approved', assignmentMethod: 'Auto', submissionNote: null, comment: 'Hồ sơ hợp lệ.', submittedAt: hoursAgo(90), reviewedAt: hoursAgo(80) }],
    }),
    makeCase(6, 19, 'Kho ảnh gia đình', 'In_Progress', {
      submittedAt: hoursAgo(120), releasedAt: hoursAgo(100),
      documents: [doc(806, 506, 'SupportingEvidence', 'bien-ban-ban-giao.pdf', hoursAgo(30), 1)],
      reviews: [{ verificationId: 706, round: 1, status: 'Approved', assignmentMethod: 'Auto', submissionNote: null, comment: 'Đủ điều kiện bàn giao.', submittedAt: hoursAgo(120), reviewedAt: hoursAgo(101) }],
    }),
    makeCase(7, 20, 'Kho cũ 2025', 'Completed', {
      submittedAt: hoursAgo(300), releasedAt: hoursAgo(280), completedAt: hoursAgo(260),
      reviews: [{ verificationId: 707, round: 1, status: 'Approved', assignmentMethod: 'Auto', submissionNote: null, comment: null, submittedAt: hoursAgo(300), reviewedAt: hoursAgo(281) }],
    }),
    makeCase(8, 21, 'Kho đã đóng', 'Cancelled', { cancelledAt: hoursAgo(150), cancelReason: 'Chủ sở hữu hủy hồ sơ.' }),
    makeCase(20, 22, 'Kho thư từ cá nhân', 'Rejected', {
      submittedAt: hoursAgo(45),
      documents: [doc(810, 520, 'DeathCertificate', 'giay-chung-tu-20.pdf', hoursAgo(50))],
      reviews: [{ verificationId: 710, round: 1, status: 'Rejected', assignmentMethod: 'Auto', submissionNote: null, comment: 'Thông tin trên giấy chứng tử không khớp với chủ sở hữu.', submittedAt: hoursAgo(45), reviewedAt: hoursAgo(30) }],
    }),
  ]
  // Hồ sơ của tài khoản đa vai trò (multi@, id 6) để kiểm tra lọc theo người thi hành.
  cases.push({ ...makeCase(9, 30, 'Kho của tài khoản khác', 'Draft'), executorId: 6, executorName: 'Đa Vai Trò' })

  const assignment = (assignmentId, vaultId, vaultName, status, extra = {}) => ({
    assignmentId, vaultId, vaultName, ...OWNER, ...EXECUTOR, status, assignmentMethod: 'OwnerNominated', candidatePoolSize: null,
    assignedByUserId: 1, assignedAt: hoursAgo(72), acceptDeadline: status === 'Pending' ? hoursLater(48) : null,
    respondedAt: status === 'Pending' ? null : hoursAgo(60), endedAt: null, endReason: null, ...extra,
  })

  // Tin nhắn trao đổi (ConversationMessageDto + caseId). isRead/readAt = phía người nhận đã đọc chưa.
  const msg = (messageId, caseId, sender, content, hours, extra = {}) => ({
    messageId, caseId, ...sender, content, messageType: 'Text', attachment: null,
    sentAt: hoursAgo(hours), isRead: true, readAt: hoursAgo(hours - 0.5), ...extra,
  })
  const messages = [
    msg(1, 506, LEGAL, 'Chào anh, hồ sơ đã mở bàn giao. Anh cập nhật giúp tiến độ bàn giao tài khoản ngân hàng nhé.', 26),
    msg(2, 506, EXEC_SENDER, 'Chào chị, tôi đã hẹn chi nhánh ngân hàng vào thứ Hai tuần sau.', 25),
    msg(3, 506, EXEC_SENDER, 'Tôi gửi kèm biên bản bàn giao nháp.', 24, {
      messageType: 'Attachment',
      attachment: { documentId: 806, fileName: 'bien-ban-ban-giao.pdf', contentType: 'application/pdf', sizeBytes: 182340, sha256: '0806'.repeat(16) },
    }),
    msg(4, 506, LEGAL, 'Đã nhận. Khi ký xong biên bản, anh tải bản có chữ ký lên giúp tôi.', 2, { isRead: false, readAt: null }),
    msg(5, 507, LEGAL, 'Hồ sơ đã hoàn tất, cảm ơn anh.', 255),
  ]

  return {
    version: VERSION,
    nextMessageId: 100,
    messages,
    nextCaseNo: 10,
    nextDocumentId: 900,
    nextHistoryId: 9000,
    assignments: [
      assignment(301, 11, 'Kho tiết kiệm hưu trí', 'Pending'),
      assignment(302, 13, 'Kho tài liệu học tập', 'Active'),
      assignment(305, 18, 'Kho bất động sản số', 'Active'),
      assignment(306, 19, 'Kho ảnh gia đình', 'Active'),
      assignment(303, 14, 'Kho đã từ chối', 'Declined', { endedAt: hoursAgo(50), endReason: 'Không đủ thời gian phụ trách.' }),
      { ...assignment(304, 30, 'Kho của tài khoản khác', 'Active'), executorId: 6, executorName: 'Đa Vai Trò' },
    ],
    cases,
  }
}

function hasStorage() {
  try {
    return typeof window !== 'undefined' && !!window.localStorage
  } catch {
    return false
  }
}

let state = null

export function executorDb() {
  if (state) return state
  if (hasStorage()) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY))
      if (saved?.version === VERSION) {
        state = saved
        return state
      }
    } catch {
      /* hỏng → seed lại */
    }
  }
  state = seed()
  return state
}

export function persistExecutorDb() {
  if (hasStorage()) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(executorDb()))
}

/** Dùng trong test để có dữ liệu sạch. */
export function resetExecutorDb() {
  state = seed()
  if (hasStorage()) window.localStorage.removeItem(STORAGE_KEY)
}
