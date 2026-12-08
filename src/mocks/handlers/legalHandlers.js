import { http, HttpResponse } from 'msw'
import { executorDb, persistExecutorDb } from '../executorDb'
import { userFromRequest } from '../helpers'
import { canChatOnCase } from '../../utils/handoverStatus'
import { mockAttachment, readMessageInput } from '../multipart'

// Mock GỌN cho tag Legal (+ trao đổi / timeline với vai trò LegalVerifier) theo swagger /api/v1.
// Dùng CHUNG dữ liệu hồ sơ với mock Executor (executorDb) → người thẩm định quyết định thì cổng Người thi hành
// thấy trạng thái đổi theo. Mọi vòng thẩm định trong dữ liệu mẫu coi như giao cho verifier@ (id 3).
// Người gọi không phải LegalVerifier → trả undefined để MSW chuyển sang handler kế tiếp.
const API = '*/api/v1'
const VERIFIER = { verifierId: 3, verifierName: 'Lê Thẩm Định' }

function problem(status, code, detail, errors) {
  return HttpResponse.json({ title: detail, status, detail, ...(code ? { code } : {}), ...(errors ? { errors } : {}) }, { status })
}
const unauthenticated = () => problem(401, 'UNAUTHENTICATED', 'Unauthorized')
const notFound = () => problem(404, 'NOT_FOUND', 'Not found')
const forbidden = () => problem(403, 'FORBIDDEN', 'Forbidden')

/** { user } khi là LegalVerifier; { pass: true } để nhường handler khác; { err } khi chưa đăng nhập. */
function legalFrom(request) {
  const user = userFromRequest(request)
  if (!user) return { err: unauthenticated() }
  if (!user.roles.includes('LegalVerifier')) return { pass: true }
  return { user }
}

const latestReview = (c) => [...(c.reviews ?? [])].sort((a, b) => b.round - a.round)[0]
const visibleCases = () => executorDb().cases.filter((c) => (c.reviews ?? []).length > 0)
const findCase = (id) => visibleCases().find((c) => c.caseId === Number(id))
const canDecide = (c) => c.status === 'Pending_Legal' && latestReview(c)?.status === 'Pending'

function signatureFor(review) {
  if (!review.reviewedAt) return null
  return {
    signatureId: review.verificationId * 10, verificationId: review.verificationId, signingKeyId: 1, signerId: VERIFIER.verifierId,
    algorithm: 'ECDSA_P256_SHA256', signedContentHash: `${review.verificationId}`.repeat(16).slice(0, 64), signedPayload: '',
    signatureData: '', publicKeyFingerprint: 'SHA256:mock-fingerprint', certificateInfo: `CN=${VERIFIER.verifierName}, O=AeternaVault (mô phỏng)`,
    status: 'Valid', signedAt: review.reviewedAt,
  }
}

function summaryOf(c) {
  const r = latestReview(c)
  return {
    caseId: c.caseId, caseNumber: c.caseNumber, vaultId: c.vaultId, vaultName: c.vaultName, ownerId: c.ownerId, ownerName: c.ownerName,
    executorId: c.executorId, executorName: c.executorName, status: c.status, verificationId: r.verificationId, round: r.round,
    verificationStatus: r.status, initiatedAt: c.initiatedAt, submittedAt: c.submittedAt, releasedAt: c.releasedAt,
    reviewedAt: r.reviewedAt, version: c.version,
  }
}

function detailOf(c) {
  return {
    caseId: c.caseId, caseNumber: c.caseNumber, vaultId: c.vaultId, vaultName: c.vaultName, vaultDescription: c.vaultDescription,
    ownerId: c.ownerId, ownerName: c.ownerName, executorId: c.executorId, executorName: c.executorName, requestType: c.requestType,
    status: c.status, currentRound: latestReview(c).round, canDecide: canDecide(c), initiatedAt: c.initiatedAt,
    submittedAt: c.submittedAt, releasedAt: c.releasedAt, completedAt: c.completedAt, cancelledAt: c.cancelledAt,
    cancelReason: c.cancelReason, version: c.version,
    assets: (c.assets ?? []).map((a) => ({
      assetId: a.assetId, assetName: a.assetName, assetType: a.assetType, description: a.description, status: a.status,
      allocations: (a.beneficiaries ?? []).map((b) => ({
        assignmentId: b.assignmentId, beneficiaryId: b.beneficiaryId, beneficiaryName: b.beneficiaryName, allocation: b.allocation, status: 'Active',
      })),
    })),
    documents: c.documents ?? [],
    reviews: (c.reviews ?? []).map((r) => ({ ...r, ...VERIFIER, signature: signatureFor(r) })),
    timeline: c.timeline ?? [],
  }
}

const paged = (items, url) => {
  const page = Number(url.searchParams.get('Page')) || 1
  const pageSize = Number(url.searchParams.get('PageSize')) || 20
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: items.length }
}

/** Ghi quyết định: cập nhật vòng thẩm định, trạng thái hồ sơ, dòng thời gian, version. */
function decide(request, params, { toStatus, reviewStatus, action, requireComment }) {
  return (async () => {
    const { user, err, pass } = legalFrom(request)
    if (pass) return undefined
    if (err) return err
    const c = findCase(params.id)
    if (!c) return notFound()
    const body = await request.json().catch(() => ({}))
    const comment = String(body?.comment ?? '').trim()
    if (requireComment && !comment) return problem(400, 'VALIDATION_FAILED', 'One or more validation errors occurred.', { comment: ['Comment is required.'] })
    if (body?.version && body.version !== c.version) return problem(409, 'CONCURRENCY_CONFLICT', 'The case was modified by someone else.')
    if (!canDecide(c)) return problem(409, null, 'The case is not awaiting a legal decision.')

    const d = executorDb()
    const now = new Date().toISOString()
    const review = latestReview(c)
    Object.assign(review, { status: reviewStatus, comment: comment || null, reviewedAt: now })
    c.timeline.push({
      historyId: d.nextHistoryId++, fromStatus: c.status, toStatus, action, actorRole: 'LegalVerifier',
      actorName: user.fullName, reason: comment || null, occurredAt: now,
    })
    c.status = toStatus
    c.version = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`
    persistExecutorDb()
    return HttpResponse.json({
      caseId: c.caseId, caseNumber: c.caseNumber, verificationId: review.verificationId, round: review.round,
      verificationStatus: reviewStatus, caseStatus: c.status, vaultStatus: toStatus === 'Approved' ? 'UnderHandover' : 'Active',
      comment: review.comment, decidedAt: now, releasedAt: c.releasedAt, grantsCreated: 0, version: c.version, signature: signatureFor(review),
    })
  })()
}

export const legalHandlers = [
  http.get(`${API}/legal/cases`, ({ request }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return forbidden()
    if (err) return err
    const url = new URL(request.url)
    const status = url.searchParams.get('Status')
    const list = visibleCases().filter((c) => !status || c.status === status).map(summaryOf)
    return HttpResponse.json(paged(list, url))
  }),

  http.get(`${API}/legal/cases/:id`, ({ request, params }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return forbidden()
    if (err) return err
    const c = findCase(params.id)
    return c ? HttpResponse.json(detailOf(c)) : notFound()
  }),

  http.get(`${API}/legal/cases/:id/documents`, ({ request, params }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return forbidden()
    if (err) return err
    const c = findCase(params.id)
    return c ? HttpResponse.json(c.documents ?? []) : notFound()
  }),

  http.get(`${API}/legal/cases/:id/documents/:docId/content`, ({ request, params }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return forbidden()
    if (err) return err
    const doc = findCase(params.id)?.documents.find((x) => x.documentId === Number(params.docId))
    if (!doc) return notFound()
    return new HttpResponse(`Tệp mô phỏng: ${doc.fileName}`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }),

  // Mô phỏng: tệp 802 (bản quét mờ) có chữ ký không hợp lệ, còn lại hợp lệ.
  http.post(`${API}/legal/cases/:id/documents/:docId/verify-signature`, ({ request, params }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return forbidden()
    if (err) return err
    const doc = findCase(params.id)?.documents.find((x) => x.documentId === Number(params.docId))
    if (!doc) return notFound()
    // Như BE: lưu lại lần kiểm tra gần nhất trên giấy tờ (HandoverDocumentDto.lastSignatureVerification).
    doc.lastSignatureVerification = {
      valid: doc.documentId !== 802, signer: 'Ủy ban nhân dân phường (mô phỏng)', algorithm: 'RSA_SHA256',
      verifiedAt: new Date().toISOString(), provider: 'Mock CA',
    }
    persistExecutorDb()
    return HttpResponse.json(doc.lastSignatureVerification)
  }),

  http.post(`${API}/legal/cases/:id/approve`, ({ request, params }) => decide(request, params, {
    toStatus: 'Approved', reviewStatus: 'Approved', action: 'VerifierApprove', requireComment: false,
  })),
  http.post(`${API}/legal/cases/:id/reject`, ({ request, params }) => decide(request, params, {
    toStatus: 'Rejected', reviewStatus: 'Rejected', action: 'VerifierReject', requireComment: true,
  })),
  http.post(`${API}/legal/cases/:id/request-info`, ({ request, params }) => decide(request, params, {
    toStatus: 'Additional_Info', reviewStatus: 'Additional_Info', action: 'VerifierRequestInfo', requireComment: true,
  })),

  http.get(`${API}/legal/history`, ({ request }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return forbidden()
    if (err) return err
    const url = new URL(request.url)
    const decision = url.searchParams.get('Decision')
    const items = visibleCases()
      .flatMap((c) => c.reviews.filter((r) => r.status !== 'Pending').map((r) => ({
        verificationId: r.verificationId, caseId: c.caseId, caseNumber: c.caseNumber, vaultId: c.vaultId, vaultName: c.vaultName,
        ownerId: c.ownerId, ownerName: c.ownerName, executorId: c.executorId, executorName: c.executorName, round: r.round,
        decision: r.status, caseStatus: c.status, comment: r.comment, submittedAt: r.submittedAt, reviewedAt: r.reviewedAt, signature: signatureFor(r),
      })))
      .filter((h) => !decision || h.decision === decision)
      .sort((a, b) => new Date(b.reviewedAt) - new Date(a.reviewedAt))
    return HttpResponse.json(paged(items, url))
  }),

  // ---- Trao đổi & dòng thời gian với vai trò Người thẩm định ----
  http.get(`${API}/handover-cases/:id/conversation/messages`, ({ request, params }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return undefined
    if (err) return err
    if (!findCase(params.id)) return notFound()
    const all = executorDb().messages
      .filter((m) => m.caseId === Number(params.id))
      .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt) || b.messageId - a.messageId)
      .map(({ caseId: _c, ...m }) => m)
    return HttpResponse.json(paged(all, new URL(request.url)))
  }),

  http.post(`${API}/handover-cases/:id/conversation/messages`, async ({ request, params }) => {
    const { user, err, pass } = legalFrom(request)
    if (pass) return undefined
    if (err) return err
    const c = findCase(params.id)
    if (!c) return notFound()
    if (!canChatOnCase(c.status)) return problem(409, 'CONVERSATION_READ_ONLY', 'The conversation is read-only.')
    const { content, file } = await readMessageInput(request)
    if (!content && !file) return problem(400, 'VALIDATION_FAILED', 'One or more validation errors occurred.', { content: ['Required.'] })
    const d = executorDb()
    const message = {
      messageId: d.nextMessageId++, caseId: c.caseId, senderId: user.id, senderName: user.fullName, senderRole: 'LegalVerifier',
      content: content || null, messageType: file ? 'Attachment' : 'Text', attachment: file ? mockAttachment(d.nextDocumentId++, file) : null,
      sentAt: new Date().toISOString(), isRead: false, readAt: null,
    }
    d.messages.push(message)
    persistExecutorDb()
    const { caseId: _c, ...dto } = message
    return HttpResponse.json(dto, { status: 201 })
  }),

  http.post(`${API}/handover-cases/:id/conversation/read`, ({ request, params }) => {
    const { user, err, pass } = legalFrom(request)
    if (pass) return undefined
    if (err) return err
    const c = findCase(params.id)
    if (!c) return notFound()
    const readAt = new Date().toISOString()
    const unread = executorDb().messages.filter((m) => m.caseId === c.caseId && m.senderId !== user.id && !m.isRead)
    unread.forEach((m) => Object.assign(m, { isRead: true, readAt }))
    persistExecutorDb()
    return HttpResponse.json({ markedCount: unread.length, readAt })
  }),

  http.get(`${API}/handover-cases/:id/timeline`, ({ request, params }) => {
    const { err, pass } = legalFrom(request)
    if (pass) return undefined
    if (err) return err
    const c = findCase(params.id)
    return c ? HttpResponse.json(c.timeline) : notFound()
  }),
]
