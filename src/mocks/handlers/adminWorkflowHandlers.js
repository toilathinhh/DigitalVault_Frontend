import { http, HttpResponse } from 'msw'
import { db } from '../db'
import { userFromRequest } from '../helpers'
import { adminWorkflowDb } from '../adminWorkflowDb'
import { allowedAdminActions, validateAdminReason, ADMIN_CASE_STATUS } from '../../utils/adminHandover'
import { POLICY_GROUPS, validatePolicy, validateSetting } from '../../utils/adminSettings'

const API = '*/api/v1/admin'
const problem = (status, code, detail, errors) => HttpResponse.json({ status, code, detail, ...(errors ? { errors } : {}) }, { status })
function authorize(request) {
  const user = userFromRequest(request)
  return !user ? problem(401, 'UNAUTHENTICATED', 'Unauthorized') : !user.roles.includes('Admin') ? problem(403, 'FORBIDDEN', 'Forbidden') : null
}
const guarded = handler => async args => authorize(args.request) ?? handler(args)
const validation = (key, message) => problem(400, 'VALIDATION_FAILED', message, { [key]: [message] })

export const adminWorkflowHandlers = [
  http.get(`${API}/handover-cases`, guarded(({ request }) => {
    const q = new URL(request.url).searchParams, status = q.get('Status')
    const page = Number(q.get('Page') || 1), pageSize = Number(q.get('PageSize') || 20)
    if (status && !ADMIN_CASE_STATUS[status]) return validation('status', 'Invalid status')
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) return validation('page', 'Invalid page')
    const rows = adminWorkflowDb().cases.filter(c => !status || c.status === status)
    const items = rows.slice((page - 1) * pageSize, page * pageSize).map(({ assets: _a, documents: _d, reviews: _r, timeline: _t, vaultHandoverInstructions: _i, ...summary }) => summary)
    return HttpResponse.json({ items, page, pageSize, totalCount: rows.length })
  })),
  http.get(`${API}/handover-cases/:caseId`, guarded(({ params }) => {
    const record = adminWorkflowDb().cases.find(c => c.caseId === Number(params.caseId))
    return record ? HttpResponse.json(record) : problem(404, 'NOT_FOUND', 'Not found')
  })),
  ...[['reassign-executor', 'executor'], ['reassign-verifier', 'verifier'], ['cancel', 'cancel']].map(([path, action]) =>
    http.post(`${API}/handover-cases/:caseId/${path}`, guarded(async ({ request, params }) => {
      const record = adminWorkflowDb().cases.find(c => c.caseId === Number(params.caseId))
      if (!record) return problem(404, 'NOT_FOUND', 'Not found')
      const body = await request.json(), error = validateAdminReason(body.reason)
      if (error) return validation('reason', error)
      if (!allowedAdminActions(record).includes(action)) return problem(409, 'HANDOVER_INVALID_STATE', 'Invalid state')
      if (action === 'executor') {
        const candidate = db().users.find(u => (body.executorUserId == null || u.id === body.executorUserId) && u.roles.includes('Executor') && u.status === 'Active' && u.id !== record.executorId && u.id !== record.ownerId && u.professional?.isAcceptingCases !== false)
        if (!candidate) return problem(422, body.executorUserId == null ? 'NO_ELIGIBLE_EXECUTOR' : 'EXECUTOR_NOT_ELIGIBLE', 'No eligible executor')
        record.executorId = candidate.id; record.executorName = candidate.fullName; record.status = 'Pending_Executor'
      } else if (action === 'cancel') {
        record.status = 'Cancelled'; record.cancelReason = body.reason.trim(); record.cancelledAt = new Date().toISOString()
      }
      record.version = crypto.randomUUID()
      record.timeline.push({ historyId: record.timeline.length + 1, action: action === 'cancel' ? 'AdminCancel' : action === 'executor' ? 'AdminReassignExecutor' : 'AdminReassignVerifier', fromStatus: null, toStatus: record.status, actorRole: 'Admin', occurredAt: new Date().toISOString(), reason: body.reason.trim() })
      return HttpResponse.json(record)
    }))),
  http.get(`${API}/settings`, guarded(() => HttpResponse.json(adminWorkflowDb().settings))),
  ...Object.entries(POLICY_GROUPS).flatMap(([group, config]) => {
    const path = group === 'life' ? 'dead-man-switch' : group
    return [
      http.get(`${API}/settings/${path}`, guarded(() => HttpResponse.json(adminWorkflowDb().policies[group]))),
      http.put(`${API}/settings/${path}`, guarded(async ({ request }) => {
        const body = await request.json(), errors = validatePolicy(group, body)
        if (Object.keys(errors).length) return validation('value', Object.values(errors)[0])
        const store = adminWorkflowDb()
        store.policies[group] = body
        const row = store.settings.find(s => s.key === config.settingKey)
        Object.assign(row, { value: JSON.stringify(body), updatedAt: new Date().toISOString(), updatedBy: userFromRequest(request).id })
        return HttpResponse.json(body)
      })),
    ]
  }),
  http.put(`${API}/settings/:key`, guarded(async ({ request, params }) => {
    const body = await request.json(), error = validateSetting(params.key, body.value)
    if (error || typeof body.value !== 'string' || body.value.length > 2000) return validation('value', error || 'Invalid value')
    const store = adminWorkflowDb(), row = store.settings.find(s => s.key === params.key)
    if (!row) return problem(404, 'NOT_FOUND', 'Not found')
    Object.assign(row, { value: body.value.trim(), updatedBy: userFromRequest(request).id, updatedAt: new Date().toISOString() })
    return HttpResponse.json(row)
  })),
]
