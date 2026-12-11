import axiosClient from './axiosClient'

// Cổng Người thi hành — tag Executor + HandoverCases trong swagger BE /api/v1. Mỗi hàm trả `data` thuần.
// Danh sách có phân trang: { items, page, pageSize, totalCount }.

const paged = ({ status, page, pageSize } = {}) => ({
  ...(status ? { Status: status } : {}),
  ...(page ? { Page: page } : {}),
  ...(pageSize ? { PageSize: pageSize } : {}),
})

// ---------- Phân công kho (assignments) ----------

/** GET /executor/assignments → ExecutorAssignmentDtoPagedResult */
export async function listAssignments(params, { signal } = {}) {
  const res = await axiosClient.get('/executor/assignments', { params: paged(params), signal })
  return res.data
}

export async function hasActiveAssignment(vaultId, executorId, signal) {
  const pageSize = 100
  for (let page = 1; ; page++) {
    const result = await listAssignments({ status: 'Active', page, pageSize }, { signal })
    if (!Array.isArray(result?.items) || !Number.isInteger(result.totalCount) || result.totalCount < 0) {
      throw new Error('Chưa nhận được danh sách phân công hợp lệ.')
    }
    if (result.items.some(item => item.status === 'Active' && item.vaultId === vaultId && String(item.executorId) === String(executorId))) return true
    if (!result.items.length || page * pageSize >= result.totalCount) return false
  }
}

/** POST /executor/assignments/{id}/accept → ExecutorAssignmentDto */
export async function acceptAssignment(assignmentId) {
  const res = await axiosClient.post(`/executor/assignments/${assignmentId}/accept`)
  return res.data
}

/** POST /executor/assignments/{id}/decline { reason } → ExecutorAssignmentDto */
export async function declineAssignment(assignmentId, reason) {
  const res = await axiosClient.post(`/executor/assignments/${assignmentId}/decline`, { reason })
  return res.data
}

/** POST /executor/assignments/{id}/handover-cases → HandoverCaseSummaryDto (Executor tự tạo hồ sơ cho kho). */
export async function createCaseFromAssignment(assignmentId) {
  const res = await axiosClient.post(`/executor/assignments/${assignmentId}/handover-cases`)
  return res.data
}

// ---------- Hồ sơ bàn giao (cases) ----------

/** GET /executor/cases → HandoverCaseSummaryDtoPagedResult */
export async function listCases(params) {
  const res = await axiosClient.get('/executor/cases', { params: paged(params) })
  return res.data
}

/**
 * Lấy mọi hồ sơ thuộc các trạng thái cho trước (gọi từng trạng thái rồi gộp, mới nhất trước).
 * Swagger chỉ có tham số `Status` đơn lẻ nên không lọc nhiều trạng thái trong một lần gọi.
 * Một trạng thái lỗi (vd BE không nhận giá trị đó) không làm hỏng cả danh sách: vẫn trả phần lấy được;
 * chỉ ném lỗi khi mọi lần gọi đều lỗi.
 */
export async function listCasesByStatuses(statuses, pageSize = 100) {
  const settled = await Promise.allSettled(statuses.map((status) => listCases({ status, page: 1, pageSize })))
  const ok = settled.filter((r) => r.status === 'fulfilled')
  if (settled.length > 0 && ok.length === 0) throw settled[0].reason
  const seen = new Set()
  return ok
    .flatMap((r) => r.value?.items ?? [])
    .filter((c) => (seen.has(c.caseId) ? false : seen.add(c.caseId)))
    .sort((a, b) => new Date(b.initiatedAt).getTime() - new Date(a.initiatedAt).getTime())
}

/** GET /executor/cases/{id} → HandoverCaseDetailDto */
export async function getCase(caseId) {
  const res = await axiosClient.get(`/executor/cases/${caseId}`)
  return res.data
}

/** POST /executor/cases/{id}/accept → HandoverCaseSummaryDto */
export async function acceptCase(caseId) {
  const res = await axiosClient.post(`/executor/cases/${caseId}/accept`)
  return res.data
}

/** POST /executor/cases/{id}/decline { reason } → HandoverCaseSummaryDto */
export async function declineCase(caseId, reason) {
  const res = await axiosClient.post(`/executor/cases/${caseId}/decline`, { reason })
  return res.data
}

/** POST /executor/cases/{id}/death-certificate (multipart: File) → HandoverDocumentDto */
export async function uploadDeathCertificate(caseId, file) {
  const form = new FormData()
  form.append('File', file)
  const res = await axiosClient.post(`/executor/cases/${caseId}/death-certificate`, form)
  return res.data
}

/** POST /executor/cases/{id}/documents (multipart: File, DocumentType) → HandoverDocumentDto */
export async function uploadCaseDocument(caseId, file, documentType) {
  const form = new FormData()
  form.append('File', file)
  form.append('DocumentType', documentType)
  const res = await axiosClient.post(`/executor/cases/${caseId}/documents`, form)
  return res.data
}

/** GET /executor/cases/{id}/documents → HandoverDocumentDto[] */
export async function listCaseDocuments(caseId) {
  const res = await axiosClient.get(`/executor/cases/${caseId}/documents`)
  return res.data
}

/** GET /executor/cases/{id}/documents/{docId}/content → Blob (tệp gốc, BE ghi nhật ký mỗi lần tải). */
export async function downloadCaseDocument(caseId, documentId) {
  const res = await axiosClient.get(`/executor/cases/${caseId}/documents/${documentId}/content`, {
    responseType: 'blob',
  })
  return res.data
}

/** POST /executor/cases/{id}/submit { note } → HandoverCaseSummaryDto (gửi thẩm định pháp lý). */
export async function submitCase(caseId, note) {
  const res = await axiosClient.post(`/executor/cases/${caseId}/submit`, { note: note || null })
  return res.data
}

/**
 * POST /executor/cases/{id}/release { note } → bắt đầu bàn giao: Approved → In_Progress, mở quyền cho người thụ hưởng.
 * Lỗi: 409 HANDOVER_INVALID_STATE / COOLING_OFF_ACTIVE, 422 CANNOT_RELEASE.
 */
export async function releaseCase(caseId, note) {
  const res = await axiosClient.post(`/executor/cases/${caseId}/release`, { note: note || null })
  return res.data
}

/** POST /executor/cases/{id}/complete → HandoverCaseSummaryDto. Body is optional. */
export async function completeCase(caseId) {
  const res = await axiosClient.post(`/executor/cases/${caseId}/complete`)
  return res.data
}

/** GET /handover-cases/{id}/timeline → CaseTimelineEntryDto[] */
export async function getCaseTimeline(caseId) {
  const res = await axiosClient.get(`/handover-cases/${caseId}/timeline`)
  return res.data
}
