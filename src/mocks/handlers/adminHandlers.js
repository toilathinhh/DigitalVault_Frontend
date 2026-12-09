import { http, HttpResponse } from 'msw'
import { db, persist } from '../db'
import { userFromRequest } from '../helpers'
import { hasProfessionalRole } from '../../utils/adminUsers'

// Mock GỌN cho tag Admin (đợt 1) — dùng chung danh sách người dùng với mock đăng nhập (db().users).
const API = '*/api/v1/admin'
const CREATED_AT = '2026-12-01T08:00:00Z'

function problem(status, code, detail) {
  return HttpResponse.json({ status, title: detail, detail, code }, { status })
}

function adminFrom(request) {
  const user = userFromRequest(request)
  if (!user) return { err: problem(401, 'UNAUTHENTICATED', 'Unauthorized') }
  if (!user.roles.includes('Admin')) return { err: problem(403, 'FORBIDDEN', 'Forbidden') }
  return { user }
}

const summaryOf = (u) => ({
  userId: u.id, fullName: u.fullName, email: u.email, status: u.status, roles: u.roles, createdAt: u.createdAt ?? CREATED_AT,
  isAcceptingCases: u.professional?.isAcceptingCases ?? false, maxActiveCases: u.professional?.maxActiveCases ?? 0,
})

const detailOf = (u) => ({
  userId: u.id, fullName: u.fullName, email: u.email, phone: u.phone ?? null, status: u.status, roles: u.roles,
  hasPassword: Boolean(u.password), twoFactorEnabled: Boolean(u.twoFactorMethod), createdAt: u.createdAt ?? CREATED_AT,
  updatedAt: u.updatedAt ?? CREATED_AT,
  professionalProfile: u.professional
    ? { professionType: u.roles.includes('LegalVerifier') ? 'LegalVerifier' : 'Executor', verifiedAt: null, verifiedBy: null, ...u.professional }
    : null,
})

/** Chạy `fn(admin, target, body)` cho một người dùng cụ thể. */
async function onUser(request, params, fn) {
  const { user, err } = adminFrom(request)
  if (err) return err
  const target = db().users.find((u) => u.id === Number(params.userId))
  if (!target) return problem(404, 'NOT_FOUND', 'Not found')
  const body = request.method === 'GET' ? {} : await request.json().catch(() => ({}))
  const failed = fn(user, target, body)
  if (failed) return failed
  if (request.method !== 'GET') {
    target.updatedAt = new Date().toISOString()
    persist()
  }
  return HttpResponse.json(detailOf(target))
}

// Giống phản hồi thật của BE (mã quyền, mô tả tiếng Anh).
const RBAC = [
  {
    role: 'Admin', description: 'Admin (mock)',
    capabilities: ['admin:users:read', 'admin:users:create', 'admin:users:update', 'admin:users:reset-password', 'admin:users:roles', 'admin:users:lock', 'admin:users:professional-profile', 'admin:cases:read', 'admin:cases:reassign', 'admin:cases:cancel', 'admin:settings:read', 'admin:settings:write', 'admin:stats:read', 'admin:rbac:read', 'admin:security-alerts:read', 'admin:security-alerts:resolve', 'admin:integrations:read', 'admin:integrations:check', 'admin:audit-logs:read'],
  },
  {
    role: 'Owner', description: 'Owner (mock)',
    capabilities: ['vaults:crud', 'assets:crud', 'assets:secret:read', 'allocations:manage', 'documents:manage', 'executors:nominate', 'proof-of-life:manage', 'handover:halt', 'handover:read-own', 'vaults:access-log'],
  },
  {
    role: 'Executor', description: 'Executor (mock)',
    capabilities: ['assignments:accept', 'assignments:decline', 'handover:open', 'handover:accept', 'handover:decline', 'handover:upload-documents', 'handover:submit-legal', 'handover:release', 'handover:conversation', 'handover:timeline'],
  },
  {
    role: 'LegalVerifier', description: 'LegalVerifier (mock)',
    capabilities: ['legal:cases:read', 'legal:documents:download', 'legal:signature:verify', 'legal:approve', 'legal:reject', 'legal:request-info', 'legal:history:read', 'handover:conversation', 'handover:timeline'],
  },
  {
    role: 'Beneficiary', description: 'Beneficiary (mock)',
    capabilities: ['beneficiary:step-up', 'beneficiary:inheritances:read', 'beneficiary:secret:decrypt', 'beneficiary:documents:download', 'beneficiary:receipt:confirm'],
  },
]

export const adminHandlers = [
  http.get(`${API}/stats`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const { users } = db()
    return HttpResponse.json({
      totalUsers: users.length, activeUsers: users.filter((u) => u.status === 'Active').length,
      lockedUsers: users.filter((u) => u.status === 'Locked').length,
      totalVaults: 6, activeVaults: 3, underHandoverVaults: 1, releasedVaults: 1, closedVaults: 1,
      totalHandoverCases: 5, openHandoverCases: 3, pendingLegalCases: 1, completedHandoverCases: 2, openSecurityAlerts: 2,
    })
  }),

  http.get(`${API}/users`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const url = new URL(request.url)
    const [role, status] = [url.searchParams.get('Role'), url.searchParams.get('Status')]
    const search = (url.searchParams.get('Search') || '').toLowerCase()
    const page = Number(url.searchParams.get('Page')) || 1
    const pageSize = Number(url.searchParams.get('PageSize')) || 20
    const items = db().users.filter((u) => (!role || u.roles.includes(role)) && (!status || u.status === status)
      && (!search || `${u.fullName} ${u.email}`.toLowerCase().includes(search)))
    return HttpResponse.json({ items: items.slice((page - 1) * pageSize, page * pageSize).map(summaryOf), page, pageSize, totalCount: items.length })
  }),

  http.post(`${API}/users`, async ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const body = await request.json().catch(() => ({}))
    const email = String(body.email ?? '').trim().toLowerCase()
    if (!body.fullName || !email || !body.role) return problem(400, 'VALIDATION_FAILED', 'Invalid input')
    // Như BE thật: chỉ tạo được 3 vai trò nghiệp vụ.
    if (!['Executor', 'LegalVerifier', 'Admin'].includes(body.role)) {
      return HttpResponse.json({ status: 400, code: 'VALIDATION_FAILED', errors: { role: ['Role must be Executor, LegalVerifier, or Admin.'] } }, { status: 400 })
    }
    const { users } = db()
    if (users.some((u) => u.email.toLowerCase() === email)) return problem(409, 'EMAIL_ALREADY_EXISTS', 'Email already exists')
    const created = {
      id: Math.max(...users.map((u) => u.id)) + 1, fullName: body.fullName, email, roles: [body.role], status: 'Active',
      emailVerified: true, twoFactorMethod: null, createdAt: new Date().toISOString(),
      ...(body.profile ? { professional: body.profile } : {}),
    }
    users.push(created)
    persist()
    return HttpResponse.json(detailOf(created), { status: 201 })
  }),

  http.get(`${API}/users/:userId`, ({ request, params }) => onUser(request, params, () => null)),

  http.put(`${API}/users/:userId`, ({ request, params }) => onUser(request, params, (_admin, target, body) => {
    const email = String(body.email ?? '').trim().toLowerCase()
    if (!body.fullName || !email) return problem(400, 'VALIDATION_FAILED', 'Invalid input')
    if (db().users.some((u) => u.id !== target.id && u.email.toLowerCase() === email)) return problem(409, 'EMAIL_ALREADY_EXISTS', 'Email already exists')
    target.fullName = body.fullName
    target.email = email
    return null
  })),

  http.post(`${API}/users/:userId/reset-password`, ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const target = db().users.find((u) => u.id === Number(params.userId))
    if (!target) return problem(404, 'NOT_FOUND', 'Not found')
    if (target.status !== 'Active') return problem(409, 'USER_NOT_ACTIVE', 'User is not active')
    return new HttpResponse(null, { status: 204 })
  }),

  http.delete(`${API}/users/:userId`, ({ request, params }) => {
    const { user, err } = adminFrom(request)
    if (err) return err
    const target = db().users.find((u) => u.id === Number(params.userId))
    if (!target) return problem(404, 'NOT_FOUND', 'Not found')
    if (target.id === user.id) return problem(422, 'CANNOT_DELETE_SELF', 'Cannot delete yourself')
    // Xóa mềm như BE (gọi lại khi đã Disabled vẫn 204).
    target.status = 'Disabled'
    if (target.professional) target.professional = { ...target.professional, isAcceptingCases: false }
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.put(`${API}/users/:userId/roles`, ({ request, params }) => onUser(request, params, (admin, target, body) => {
    if (!Array.isArray(body.roles) || body.roles.length === 0) return problem(400, 'VALIDATION_FAILED', 'Roles are required')
    if (target.id === admin.id && !body.roles.includes('Admin')) return problem(422, 'CANNOT_REMOVE_OWN_ADMIN_ROLE', 'Cannot remove own admin role')
    target.roles = body.roles
    return null
  })),

  http.post(`${API}/users/:userId/lock`, ({ request, params }) => onUser(request, params, (admin, target, body) => {
    if (!body.reason) return problem(400, 'VALIDATION_FAILED', 'Reason is required')
    if (target.id === admin.id) return problem(422, 'CANNOT_LOCK_SELF', 'Cannot lock yourself')
    target.status = 'Locked'
    return null
  })),

  http.post(`${API}/users/:userId/unlock`, ({ request, params }) => onUser(request, params, (_admin, target) => {
    target.status = 'Active'
    return null
  })),

  http.put(`${API}/users/:userId/professional-profile`, async ({ request, params }) => {
    const res = await onUser(request, params, (_admin, target, body) => {
      if (!hasProfessionalRole(target.roles)) return problem(422, 'INVALID_PROFESSIONAL_ROLE', 'Not a professional role')
      target.professional = body
      return null
    })
    if (!res.ok) return res
    const { professionalProfile } = await res.json()
    return HttpResponse.json(professionalProfile)
  }),

  http.get(`${API}/rbac-matrix`, ({ request }) => {
    const { err } = adminFrom(request)
    return err ?? HttpResponse.json(RBAC)
  }),
]
