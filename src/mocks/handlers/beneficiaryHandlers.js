import { http, HttpResponse } from 'msw'
import { DEMO_OTP, db, persist } from '../db'
import { userFromRequest } from '../helpers'
import { addWorkflowNotification, markReceiptNotificationRead } from '../notificationInbox'
import { executorDb } from '../executorDb'

const API = '*/api/v1/beneficiary'
const TIMELINE_API = '*/api/v1/handover-cases/:caseId/timeline'
const STEP_UP_TTL_MS = 15 * 60 * 1000
const CHALLENGE_TTL_MS = 5 * 60 * 1000
const RELEASED_GRANT_STATUSES = new Set(['In_Progress', 'Received'])

function jsonError(status, message, code) {
  return HttpResponse.json(code ? { message, code } : { message }, { status })
}

function activeStepUpSession(userId) {
  const session = db().stepUpSessions?.[userId]
  if (!session) return null
  if (Date.now() >= session.expiresAt) {
    delete db().stepUpSessions[userId]
    persist()
    return null
  }
  return session
}

function requireBeneficiaryUser(request) {
  const user = userFromRequest(request)
  if (!user) return { error: jsonError(401, 'Chưa đăng nhập', 'UNAUTHENTICATED') }
  if (!user.roles?.includes('Beneficiary')) {
    return { error: jsonError(403, 'Chỉ tài khoản Người thụ hưởng mới được phép truy cập.', 'FORBIDDEN') }
  }
  return { user }
}

/** BR-24: chỉ trả các grant thuộc người thụ hưởng hiện tại và đã mở khóa (In_Progress / Received). */
function ownedReleasedGrants(userId) {
  return (db().beneficiaryGrants || []).filter(
    (g) => g.beneficiaryUserId === userId && RELEASED_GRANT_STATUSES.has(g.status),
  )
}

function toInheritanceSummaryDto(grant) {
  return {
    grantId: grant.grantId,
    assetId: grant.assetId,
    assetName: grant.assetName,
    category: grant.category,
    percentage: grant.percentage,
    vaultId: grant.vaultId,
    vaultName: grant.vaultName,
    caseId: grant.caseId,
    caseNumber: grant.caseNumber,
    status: grant.status,
    grantedAt: grant.grantedAt,
    receivedAt: grant.receivedAt,
  }
}

function toDocumentDto(doc) {
  return {
    id: doc.id,
    assetId: doc.assetId,
    fileName: doc.fileName,
    documentType: doc.documentType,
    contentType: doc.contentType,
    sizeBytes: doc.sizeBytes,
    sha256: doc.sha256,
    uploadedAt: doc.uploadedAt,
  }
}

function recordReceiptAndNotifyExecutor(grant, user) {
  const nowIso = grant.receivedAt || new Date().toISOString()
  grant.timeline = [
    ...(grant.timeline || []),
    { historyId: Date.now(), fromStatus: grant.requestStatus, toStatus: grant.requestStatus, action: 'ReceiptConfirmed', actorRole: 'Beneficiary', actorName: user.fullName, reason: grant.receiptNote || `Đã xác nhận nhận bàn giao tài sản ${grant.assetName}.`, occurredAt: nowIso },
  ]
  // Stores contain independent demo fixtures. A repeated display number alone must never join cases.
  const linkedCase = executorDb().cases.find(row => String(row.caseId) === String(grant.caseId) && String(row.vaultId) === String(grant.vaultId) && row.caseNumber === grant.caseNumber)
  if (linkedCase?.status === 'In_Progress' && linkedCase.executorId != null) {
    const siblings = (db().beneficiaryGrants || []).filter(row => String(row.caseId) === String(grant.caseId) && String(row.vaultId) === String(grant.vaultId) && row.caseNumber === grant.caseNumber && row.status !== 'Cancelled')
    if (siblings.length && siblings.every(row => row.status === 'Received')) {
      addWorkflowNotification(linkedCase.executorId, {
        role: 'Executor', type: 'AllReceiptsConfirmed', title: 'Tất cả người thụ hưởng đã xác nhận nhận bàn giao',
        message: `Tất cả người thụ hưởng của hồ sơ ${linkedCase.caseNumber} đã xác nhận nhận bàn giao. Bạn có thể hoàn tất hồ sơ khi công việc đã xong.`,
        relatedEntityType: 'HandoverRequest', relatedEntityId: linkedCase.caseId,
      })
    }
  }
  markReceiptNotificationRead(user, grant.receiptCode)
}

let nextChallengeId = 1000
let nextReceiptId = 200

export const beneficiaryHandlers = [
  http.post(`${API}/step-up/request`, ({ request }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error
    const challengeId = ++nextChallengeId
    const expiresAt = Date.now() + CHALLENGE_TTL_MS
    db().stepUpChallenges = db().stepUpChallenges || {}
    db().stepUpChallenges[auth.user.id] = { challengeId, expiresAt }
    persist()
    return HttpResponse.json({
      challengeId,
      expiresAt: new Date(expiresAt).toISOString(),
    })
  }),

  http.post(`${API}/step-up/verify`, async ({ request }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error
    const body = await request.json().catch(() => ({}))
    const challenge = db().stepUpChallenges?.[auth.user.id]
    if (!challenge || Number(challenge.challengeId) !== Number(body.challengeId) || Date.now() >= challenge.expiresAt) {
      return jsonError(400, 'Phiên gửi mã OTP đã hết hạn hoặc không hợp lệ. Vui lòng gửi lại mã mới.', 'INVALID_OTP')
    }
    if (String(body.code || '').trim() !== DEMO_OTP) {
      return jsonError(400, 'Mã xác nhận không đúng hoặc đã hết hạn.', 'INVALID_OTP')
    }

    delete db().stepUpChallenges[auth.user.id]
    const verifiedAt = Date.now()
    const expiresAt = verifiedAt + STEP_UP_TTL_MS
    db().stepUpSessions = db().stepUpSessions || {}
    db().stepUpSessions[auth.user.id] = { verifiedAt, expiresAt }
    persist()
    return HttpResponse.json({
      validUntil: new Date(expiresAt).toISOString(),
    })
  }),

  http.get(`${API}/designations`, ({ request }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error

    const map = new Map()
    ;(db().beneficiaryGrants || [])
      .filter((g) => g.beneficiaryUserId === auth.user.id)
      .forEach((g) => {
        if (!map.has(g.vaultId)) {
          map.set(g.vaultId, {
            vaultId: g.vaultId,
            vaultName: g.vaultName,
            ownerName: g.ownerName,
            status: g.vaultStatus || 'Active',
          })
        }
      })

    return HttpResponse.json(Array.from(map.values()))
  }),

  http.get(`${API}/inheritances`, ({ request }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error

    const session = activeStepUpSession(auth.user.id)
    if (!session) {
      return jsonError(
        403,
        'Phiên xác thực bổ sung chưa kích hoạt hoặc đã hết hạn. Vui lòng xác thực OTP để tiếp tục.',
        'STEP_UP_REQUIRED',
      )
    }

    const url = new URL(request.url)
    const page = Math.max(1, Number(url.searchParams.get('Page') || url.searchParams.get('page') || 1))
    const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get('PageSize') || url.searchParams.get('pageSize') || 20)))

    const allOwned = ownedReleasedGrants(auth.user.id)
    const start = (page - 1) * pageSize
    const items = allOwned.slice(start, start + pageSize).map(toInheritanceSummaryDto)

    return HttpResponse.json({
      items,
      page,
      pageSize,
      totalCount: allOwned.length,
    })
  }),

  http.get(`${API}/inheritances/:grantId`, ({ request, params }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error

    const grant = ownedReleasedGrants(auth.user.id).find((g) => String(g.grantId) === String(params.grantId))
    if (!grant) {
      return jsonError(
        404,
        'Không tìm thấy tài sản bàn giao hoặc hồ sơ chưa được mở khóa cho tài khoản của bạn.',
        'GRANT_NOT_ACCESSIBLE',
      )
    }

    const session = activeStepUpSession(auth.user.id)
    if (!session) {
      return jsonError(
        403,
        'Phiên xác thực bổ sung chưa kích hoạt hoặc đã hết hạn. Vui lòng xác thực OTP để tiếp tục.',
        'STEP_UP_REQUIRED',
      )
    }

    return HttpResponse.json({
      ...toInheritanceSummaryDto(grant),
      description: grant.description ?? null,
      secret: grant.secret || {},
      assetHandoverInstructions: grant.assetHandoverInstructions ?? null,
      vaultHandoverInstructions: grant.vaultHandoverInstructions ?? null,
    })
  }),

  http.get(`${API}/inheritances/:grantId/documents`, ({ request, params }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error

    const grant = ownedReleasedGrants(auth.user.id).find((g) => String(g.grantId) === String(params.grantId))
    if (!grant) {
      return jsonError(404, 'Không tìm thấy tài sản bàn giao thuộc quyền của bạn.', 'GRANT_NOT_ACCESSIBLE')
    }

    const session = activeStepUpSession(auth.user.id)
    if (!session) {
      return jsonError(403, 'Cần xác thực OTP trước khi xem danh sách tài liệu bàn giao.', 'STEP_UP_REQUIRED')
    }

    return HttpResponse.json((grant.documents || []).map(toDocumentDto))
  }),

  http.get(`${API}/inheritances/:grantId/documents/:documentId/content`, ({ request, params }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error

    const grant = ownedReleasedGrants(auth.user.id).find((g) => String(g.grantId) === String(params.grantId))
    if (!grant) {
      return jsonError(404, 'Không tìm thấy tài liệu trong danh sách quyền tiếp nhận của bạn.', 'GRANT_NOT_ACCESSIBLE')
    }

    const session = activeStepUpSession(auth.user.id)
    if (!session) {
      return jsonError(403, 'Phiên xác thực OTP đã hết hạn. Vui lòng xác thực lại để tải tài liệu.', 'STEP_UP_REQUIRED')
    }

    const doc = (grant.documents || []).find((d) => String(d.id) === String(params.documentId))
    if (!doc) {
      return jsonError(404, 'Không tìm thấy tệp tài liệu yêu cầu.', 'NOT_FOUND')
    }

    const body = doc.contentText || ''
    return new HttpResponse(body, {
      status: 200,
      headers: {
        'Content-Type': doc.contentType || 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      },
    })
  }),

  http.post(`${API}/inheritances/:grantId/receipt`, async ({ request, params }) => {
    const auth = requireBeneficiaryUser(request)
    if (auth.error) return auth.error

    const grant = ownedReleasedGrants(auth.user.id).find((g) => String(g.grantId) === String(params.grantId))
    if (!grant) {
      return jsonError(404, 'Không tìm thấy biên nhận bàn giao thuộc quyền của bạn.', 'GRANT_NOT_ACCESSIBLE')
    }
    if (grant.status === 'Received') {
      return jsonError(409, 'Biên nhận này đã được xác nhận trước đó.', 'RECEIPT_ALREADY_CONFIRMED')
    }

    const body = await request.json().catch(() => ({}))
    const nowIso = new Date().toISOString()
    grant.status = 'Received'
    grant.receivedAt = nowIso
    grant.receiptId = ++nextReceiptId
    grant.receiptNote = (body?.note || '').trim() || null

    recordReceiptAndNotifyExecutor(grant, auth.user)
    persist()

    return HttpResponse.json({
      receiptId: grant.receiptId,
      grantId: grant.grantId,
      requestId: grant.caseId,
      assetId: grant.assetId,
      assetName: grant.assetName,
      grantStatus: grant.status,
      requestStatus: grant.requestStatus,
      requestAutoCompleted: false,
      note: grant.receiptNote,
      confirmedAt: nowIso,
    })
  }),

  http.get(TIMELINE_API, ({ request, params }) => {
    const user = userFromRequest(request)
    if (!user || !user.roles?.includes('Beneficiary')) return undefined
    if (!ownedReleasedGrants(user.id).some((g) => String(g.caseId) === String(params.caseId))) return undefined
    return HttpResponse.json({ status: 403, title: 'Forbidden', code: 'FORBIDDEN' }, { status: 403 })
  }),
]
