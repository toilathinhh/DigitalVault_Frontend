import { http, HttpResponse } from 'msw'
import { executorDb, persistExecutorDb } from '../executorDb'
import { userFromRequest } from '../helpers'
import { canChatOnCase } from '../../utils/handoverStatus'
import { mockAttachment, parseMultipart, readMessageInput } from '../multipart'
import { db, persist } from '../db'
import { addWorkflowNotification } from '../notificationInbox'

// Giả lập tag Executor + HandoverCases của BE /api/v1, lỗi dạng ProblemResponse có `code`.
const API = '*/api/v1'

function problem(status, code, detail, errors) {
  return HttpResponse.json({ title: detail, status, detail, ...(code ? { code } : {}), ...(errors ? { errors } : {}) }, { status })
}
const unauthenticated = () => problem(401, 'UNAUTHENTICATED', 'Unauthorized')
const forbidden = () => problem(403, 'FORBIDDEN', 'Forbidden')
const notFound = () => problem(404, 'NOT_FOUND', 'Not found')
// Swagger chưa ghi mã lỗi khi sai trạng thái → mock trả 409 không kèm code (FE dùng câu mặc định theo status).
const wrongState = (detail) => problem(409, null, detail)
const validation = (errors) => problem(400, 'VALIDATION_FAILED', 'One or more validation errors occurred.', errors)

/** Người gọi phải đăng nhập và có vai trò Executor. */
function executorFrom(request) {
  const user = userFromRequest(request)
  if (!user) return { err: unauthenticated() }
  if (!user.roles.includes('Executor')) return { err: forbidden() }
  return { user }
}

function pagedResult(items, url) {
  const page = Number(url.searchParams.get('Page')) || 1
  const pageSize = Number(url.searchParams.get('PageSize')) || 20
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: items.length }
}

const summaryOf = (c) => {
  const { vaultDescription: _d, vaultHandoverInstructions: _i, assets: _a, documents: _doc, reviews: _r, timeline: _t,
    ownerLastProofOfLifeAt: _l, ownerProofOfLifeDueAt: _u, ownerProofOfLifeStatus: _s, ownerProofOfLifeOverdueDays: _o, ...summary } = c
  return summary
}

function addHistory(c, toStatus, action, user, reason = null) {
  const d = executorDb()
  c.timeline.push({
    historyId: d.nextHistoryId++, fromStatus: c.status, toStatus, action, actorRole: 'Executor',
    actorName: user.fullName, reason, occurredAt: new Date().toISOString(),
  })
  c.status = toStatus
  c.version = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`
}

function findOwnCase(user, caseId) {
  const c = executorDb().cases.find((x) => x.caseId === Number(caseId))
  if (!c) return { err: notFound() }
  if (c.executorId !== user.id) return { err: notFound() } // không lộ hồ sơ của người khác
  return { c }
}

function findOwnAssignment(user, assignmentId) {
  const a = executorDb().assignments.find((x) => x.assignmentId === Number(assignmentId))
  if (!a || a.executorId !== user.id) return { err: notFound() }
  return { a }
}

const EVIDENCE_STATUSES = ['Draft', 'Additional_Info', 'Rejected']

/**
 * Đọc multipart thủ công — dùng khi request.formData() lỗi trong Vitest (undici của Node không nhận
 * File của jsdom). Trình duyệt thật đi nhánh formData() bình thường.
 */
async function readUpload(request) {
  const copy = request.clone()
  try {
    const form = await request.formData()
    return { file: form.get('File'), documentType: form.get('DocumentType') }
  } catch {
    const fields = parseMultipart(await copy.text(), request.headers.get('content-type'))
    return { file: fields.File, documentType: fields.DocumentType }
  }
}

function addDocument(c, user, file, documentType) {
  const d = executorDb()
  const round = c.reviews.length + 1
  const doc = {
    documentId: d.nextDocumentId++, caseId: c.caseId, documentType, status: 'Active',
    fileName: file.name || 'tep-dinh-kem', contentType: file.type || 'application/octet-stream',
    sha256: 'ab'.repeat(32), sizeBytes: file.size ?? 0, reviewRound: round, uploadedBy: user.id, createdAt: new Date().toISOString(),
  }
  c.documents.push(doc)
  c.timeline.push({
    historyId: d.nextHistoryId++, fromStatus: c.status, toStatus: c.status, action: 'DocumentUploaded', actorRole: 'Executor',
    actorName: user.fullName, reason: doc.fileName, occurredAt: doc.createdAt,
  })
  return doc
}

export const executorHandlers = [
  // ---------- Phân công kho ----------
  http.get(`${API}/executor/assignments`, ({ request }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const url = new URL(request.url)
    const status = url.searchParams.get('Status')
    const items = executorDb().assignments
      .filter((a) => a.executorId === user.id && (!status || a.status === status))
      .sort((x, y) => new Date(y.assignedAt) - new Date(x.assignedAt))
    return HttpResponse.json(pagedResult(items, url))
  }),

  http.post(`${API}/executor/assignments/:id/accept`, ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { a, err: e2 } = findOwnAssignment(user, params.id)
    if (e2) return e2
    if (a.status !== 'Pending') return wrongState('The assignment is no longer pending.')
    Object.assign(a, { status: 'Active', respondedAt: new Date().toISOString(), acceptDeadline: null })
    persistExecutorDb()
    return HttpResponse.json(a)
  }),

  http.post(`${API}/executor/assignments/:id/decline`, async ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { reason } = await request.json().catch(() => ({}))
    if (!String(reason || '').trim()) return validation({ reason: ["'Reason' must not be empty."] })
    const { a, err: e2 } = findOwnAssignment(user, params.id)
    if (e2) return e2
    if (a.status !== 'Pending') return wrongState('The assignment is no longer pending.')
    const now = new Date().toISOString()
    Object.assign(a, { status: 'Declined', respondedAt: now, endedAt: now, endReason: reason.trim(), acceptDeadline: null })
    persistExecutorDb()
    return HttpResponse.json(a)
  }),

  http.post(`${API}/executor/assignments/:id/handover-cases`, ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { a, err: e2 } = findOwnAssignment(user, params.id)
    if (e2) return e2
    if (a.status !== 'Active') return wrongState('Only an active assignment can open a handover case.')
    const d = executorDb()
    const open = d.cases.find((c) => c.vaultId === a.vaultId && !['Completed', 'Cancelled', 'Declined'].includes(c.status))
    if (open) return wrongState('The vault already has an open handover case.')
    const n = d.nextCaseNo++
    const now = new Date().toISOString()
    const created = {
      caseId: 500 + n, caseNumber: `HS-2026-${String(n).padStart(3, '0')}`, vaultId: a.vaultId, vaultName: a.vaultName,
      vaultDescription: null, ownerId: a.ownerId, ownerName: a.ownerName, executorId: user.id, executorName: user.fullName,
      requestType: 'OwnerDeceased', status: 'Draft', vaultHandoverInstructions: null, initiatedAt: now,
      executorAcceptDeadline: null, submittedAt: null, releasedAt: null, completedAt: null, declinedAt: null, declineReason: null,
      cancelledAt: null, cancelReason: null, version: `${Date.now()}`, assets: [], documents: [], reviews: [],
      timeline: [{ historyId: d.nextHistoryId++, fromStatus: null, toStatus: 'Draft', action: 'Created', actorRole: 'Executor', actorName: user.fullName, reason: null, occurredAt: now }],
    }
    d.cases.push(created)
    persistExecutorDb()
    return HttpResponse.json(summaryOf(created))
  }),

  // ---------- Hồ sơ bàn giao ----------
  http.get(`${API}/executor/cases`, ({ request }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const url = new URL(request.url)
    const status = url.searchParams.get('Status')
    const items = executorDb().cases
      .filter((c) => c.executorId === user.id && (!status || c.status === status))
      .sort((x, y) => new Date(y.initiatedAt) - new Date(x.initiatedAt))
      .map(summaryOf)
    return HttpResponse.json(pagedResult(items, url))
  }),

  http.get(`${API}/executor/cases/:id`, ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: e2 } = findOwnCase(user, params.id)
    return e2 ?? HttpResponse.json(c)
  }),

  http.post(`${API}/executor/cases/:id/accept`, ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: e2 } = findOwnCase(user, params.id)
    if (e2) return e2
    if (c.status !== 'Pending_Executor') return wrongState('The case is not waiting for the executor.')
    addHistory(c, 'Draft', 'Accepted', user)
    c.executorAcceptDeadline = null
    persistExecutorDb()
    return HttpResponse.json(summaryOf(c))
  }),

  http.post(`${API}/executor/cases/:id/decline`, async ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { reason } = await request.json().catch(() => ({}))
    if (!String(reason || '').trim()) return validation({ reason: ["'Reason' must not be empty."] })
    const { c, err: e2 } = findOwnCase(user, params.id)
    if (e2) return e2
    if (c.status !== 'Pending_Executor') return wrongState('The case is not waiting for the executor.')
    addHistory(c, 'Declined', 'Declined', user, reason.trim())
    Object.assign(c, { declinedAt: new Date().toISOString(), declineReason: reason.trim(), executorAcceptDeadline: null })
    persistExecutorDb()
    return HttpResponse.json(summaryOf(c))
  }),

  http.post(`${API}/executor/cases/:id/death-certificate`, async ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: e2 } = findOwnCase(user, params.id)
    if (e2) return e2
    if (!EVIDENCE_STATUSES.includes(c.status)) return wrongState('Documents can only be added to a draft or returned case.')
    const { file } = await readUpload(request)
    if (!file || typeof file === 'string' || !file.size) return validation({ File: ["'File' must not be empty."] })
    const doc = addDocument(c, user, file, 'DeathCertificate')
    persistExecutorDb()
    return HttpResponse.json(doc)
  }),

  http.post(`${API}/executor/cases/:id/documents`, async ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: e2 } = findOwnCase(user, params.id)
    if (e2) return e2
    if (!EVIDENCE_STATUSES.includes(c.status)) return wrongState('Documents can only be added to a draft or returned case.')
    const { file, documentType } = await readUpload(request)
    const errors = {}
    if (!file || typeof file === 'string' || !file.size) errors.File = ["'File' must not be empty."]
    if (!['SupportingEvidence', 'AdditionalInformation'].includes(documentType)) errors.DocumentType = ['DocumentType must be SupportingEvidence or AdditionalInformation.']
    if (Object.keys(errors).length) return validation(errors)
    const doc = addDocument(c, user, file, documentType)
    persistExecutorDb()
    return HttpResponse.json(doc)
  }),

  http.get(`${API}/executor/cases/:id/documents`, ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: e2 } = findOwnCase(user, params.id)
    return e2 ?? HttpResponse.json(c.documents)
  }),

  http.get(`${API}/executor/cases/:id/documents/:docId/content`, ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: e2 } = findOwnCase(user, params.id)
    if (e2) return e2
    const doc = c.documents.find((x) => x.documentId === Number(params.docId))
    if (!doc) return notFound()
    return new HttpResponse(`Tệp mô phỏng: ${doc.fileName}`, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename="${doc.fileName}"` },
    })
  }),

  http.post(`${API}/executor/cases/:id/submit`, async ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { note } = await request.json().catch(() => ({}))
    const { c, err: e2 } = findOwnCase(user, params.id)
    if (e2) return e2
    if (!EVIDENCE_STATUSES.includes(c.status)) return wrongState('Only a draft or returned case can be submitted.')
    if (!c.documents.length) return HttpResponse.json({ status: 422, title: 'Evidence required', code: 'EVIDENCE_REQUIRED' }, { status: 422 })
    const now = new Date().toISOString()
    c.reviews.push({
      verificationId: 700 + c.reviews.length + c.caseId, round: c.reviews.length + 1, status: 'Pending', assignmentMethod: 'Auto',
      submissionNote: note || null, comment: null, submittedAt: now, reviewedAt: null,
    })
    addHistory(c, 'Pending_Legal', 'Submitted', user, note || null)
    c.submittedAt = now
    persistExecutorDb()
    return HttpResponse.json(summaryOf(c))
  }),

  // Bắt đầu bàn giao (Approved → In_Progress), như BE: mở quyền cho người thụ hưởng.
  http.post(`${API}/executor/cases/:id/release`, async ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: e2 } = findOwnCase(user, params.id)
    if (e2) return e2
    if (c.status !== 'Approved') return problem(409, 'HANDOVER_INVALID_STATE', 'The case is not approved.')
    const body = await request.json().catch(() => ({}))
    addHistory(c, 'In_Progress', 'ReleaseGrants', user, body?.note ?? null)
    c.releasedAt = new Date().toISOString()
    persistExecutorDb()
    return HttpResponse.json(summaryOf(c))
  }),

  http.post(`${API}/executor/cases/:id/complete`, ({ request, params }) => {
    const { user, err } = executorFrom(request)
    if (err) return err
    const { c, err: caseError } = findOwnCase(user, params.id)
    if (caseError) return caseError
    if (c.status !== 'In_Progress') return problem(409, 'HANDOVER_INVALID_STATE', 'The case is not in progress.')
    const assignment = executorDb().assignments.find(row =>
      row.vaultId === c.vaultId && row.executorId === user.id && row.status === 'Active',
    )
    if (!assignment) return notFound()
    const completedAt = new Date().toISOString()
    addHistory(c, 'Completed', 'CompleteHandover', user)
    c.completedAt = completedAt
    Object.assign(assignment, { status: 'Completed', endedAt: completedAt, endReason: 'Đã hoàn tất bàn giao.' })
    for (const grant of db().beneficiaryGrants || []) {
      if (String(grant.caseId) !== String(c.caseId) || String(grant.vaultId) !== String(c.vaultId) || grant.caseNumber !== c.caseNumber) continue
      grant.requestStatus = 'Completed'
      grant.vaultStatus = 'Closed'
      grant.timeline = [...(grant.timeline || []), c.timeline[c.timeline.length - 1]]
    }
    addWorkflowNotification(user.id, {
      role: 'Executor', type: 'HandoverCompleted', title: 'Đã hoàn tất bàn giao',
      message: `Hồ sơ ${c.caseNumber} đã hoàn tất bàn giao và kho đã đóng.`, relatedEntityType: 'HandoverRequest', relatedEntityId: c.caseId,
    })
    persist()
    persistExecutorDb()
    return HttpResponse.json(summaryOf(c))
  }),

  // ---- Trao đổi trong hồ sơ (Người thi hành ↔ Người thẩm định). Không phải Executor → nhường mock khác. ----
  http.get(`${API}/handover-cases/:id/conversation/messages`, ({ request, params }) => {
    const user = userFromRequest(request)
    if (!user) return unauthenticated()
    if (!user.roles.includes('Executor')) return undefined
    const { err } = findOwnCase(user, params.id)
    if (err) return err
    const url = new URL(request.url)
    const page = Number(url.searchParams.get('Page')) || 1
    const pageSize = Number(url.searchParams.get('PageSize')) || 20
    // BE trả tin mới nhất trước.
    const all = executorDb().messages
      .filter((m) => m.caseId === Number(params.id))
      .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt) || b.messageId - a.messageId)
      .map(({ caseId: _c, ...m }) => m)
    return HttpResponse.json({ items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: all.length })
  }),

  http.post(`${API}/handover-cases/:id/conversation/messages`, async ({ request, params }) => {
    const user = userFromRequest(request)
    if (!user) return unauthenticated()
    if (!user.roles.includes('Executor')) return undefined
    const { c, err } = findOwnCase(user, params.id)
    if (err) return err
    if (!canChatOnCase(c.status)) return problem(409, 'CONVERSATION_READ_ONLY', 'The conversation is read-only.')
    const { content, file } = await readMessageInput(request)
    if (!content && !file) return validation({ content: ['The message content or a file is required.'] })
    const d = executorDb()
    const message = {
      messageId: d.nextMessageId++, caseId: c.caseId, senderId: user.id, senderName: user.fullName, senderRole: 'Executor',
      content: content || null, messageType: file ? 'Attachment' : 'Text', attachment: file ? mockAttachment(d.nextDocumentId++, file) : null,
      sentAt: new Date().toISOString(), isRead: false, readAt: null,
    }
    d.messages.push(message)
    persistExecutorDb()
    const { caseId: _c, ...dto } = message
    return HttpResponse.json(dto, { status: 201 })
  }),

  http.post(`${API}/handover-cases/:id/conversation/read`, ({ request, params }) => {
    const user = userFromRequest(request)
    if (!user) return unauthenticated()
    if (!user.roles.includes('Executor')) return undefined
    const { c, err } = findOwnCase(user, params.id)
    if (err) return err
    const readAt = new Date().toISOString()
    const unread = executorDb().messages.filter((m) => m.caseId === c.caseId && m.senderId !== user.id && !m.isRead)
    unread.forEach((m) => Object.assign(m, { isRead: true, readAt }))
    persistExecutorDb()
    return HttpResponse.json({ markedCount: unread.length, readAt })
  }),

  http.get(`${API}/handover-cases/:id/timeline`, ({ request, params }) => {
    const user = userFromRequest(request)
    if (!user) return unauthenticated()
    const c = executorDb().cases.find((x) => x.caseId === Number(params.id))
    // Hồ sơ không thuộc mock Executor → nhường cho mock Owner (undefined = MSW chuyển sang handler kế tiếp).
    if (!c || c.executorId !== user.id) return undefined
    return HttpResponse.json(c.timeline)
  }),
]
