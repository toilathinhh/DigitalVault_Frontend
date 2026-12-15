import { http, HttpResponse } from 'msw'
import { db, persist } from '../db'
import { userFromRequest } from '../helpers'
import { invitationDb, invitationDto, persistInvitationDb, statusOfInvitation } from '../invitationDb'
import { ownerDb } from '../ownerDb'

// Mock lời mời người thi hành qua email. Phải đứng TRƯỚC handlers (ownerHandlers bắt mọi */api/v1/*).
const API = '*/api/v1'
const DAY = 86400000

const problem = (status, code, detail) => HttpResponse.json({ status, title: detail, detail, code }, { status })
const unauthorized = () => problem(401, 'UNAUTHENTICATED', 'Unauthorized')

const vaultOf = (id) => ownerDb().vaults.find((v) => String(v.id) === String(id))
const userById = (id) => db().users.find((u) => String(u.id) === String(id))
const masked = (email) => email.replace(/^(.)[^@]*/, '$1***')

const view = (i) => ({
  id: i.id, type: 'Executor', ownerName: userById(i.ownerId)?.fullName ?? '', vaultName: vaultOf(i.vaultId)?.name ?? '',
  status: statusOfInvitation(i), createdAt: i.createdAt, expiresAt: i.expiresAt,
})

function ownedVault(request, vaultId) {
  const user = userFromRequest(request)
  if (!user) return { err: unauthorized() }
  const vault = vaultOf(vaultId)
  if (!vault || String(vault.ownerId) !== String(user.id)) return { err: problem(404, 'NOT_FOUND', 'Vault not found') }
  return { user, vault }
}

/** Lời mời của đúng người đang đăng nhập (sai email → 404 như BE). */
function myInvitation(request, id) {
  const user = userFromRequest(request)
  if (!user) return { err: unauthorized() }
  const item = invitationDb().items.find((i) => i.id === Number(id) && i.email.toLowerCase() === user.email.toLowerCase())
  if (!item) return { err: problem(404, 'NOT_FOUND', 'Invitation not found') }
  const status = statusOfInvitation(item)
  if (status === 'Expired') return { err: problem(409, 'INVITATION_EXPIRED', 'Invitation expired') }
  if (status !== 'Pending') return { err: problem(409, 'INVITATION_INVALID_STATE', 'Invitation already answered') }
  return { user, item }
}

export const invitationHandlers = [
  http.post(`${API}/vaults/:vaultId/executor-invitations`, async ({ request, params }) => {
    const { user, vault, err } = ownedVault(request, params.vaultId)
    if (err) return err
    const { email = '' } = await request.json().catch(() => ({}))
    const to = email.trim().toLowerCase()
    if (!to.includes('@')) return problem(400, 'VALIDATION_FAILED', 'Email is invalid')
    if (to === user.email.toLowerCase()) return problem(422, 'CANNOT_INVITE_SELF', 'Cannot invite yourself')
    if (ownerDb().executors[vault.id]?.current) return problem(409, 'EXECUTOR_ALREADY_ASSIGNED', 'Vault already has an executor')
    const state = invitationDb()
    const now = Date.now()
    const open = state.items.filter((i) => String(i.vaultId) === String(vault.id) && statusOfInvitation(i) === 'Pending')
    if (open.some((i) => i.email === to && now - Date.parse(i.createdAt) < 60_000)) return problem(409, 'INVITATION_COOLDOWN', 'Wait 60 seconds')
    open.forEach((i) => { i.status = 'Revoked' })
    const item = {
      id: state.nextId++, token: `mock-invite-${state.nextId}-${now.toString(36)}`, vaultId: vault.id, ownerId: user.id, email: to, status: 'Pending',
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 7 * DAY).toISOString(),
    }
    state.items.push(item)
    persistInvitationDb()
    return HttpResponse.json(invitationDto(item), { status: 201 })
  }),

  http.delete(`${API}/vaults/:vaultId/executor-invitations/:invitationId`, ({ request, params }) => {
    const { vault, err } = ownedVault(request, params.vaultId)
    if (err) return err
    const item = invitationDb().items.find((i) => i.id === Number(params.invitationId) && String(i.vaultId) === String(vault.id))
    if (!item) return problem(404, 'NOT_FOUND', 'Invitation not found')
    if (statusOfInvitation(item) !== 'Pending') return problem(409, 'INVITATION_INVALID_STATE', 'Invitation already answered')
    item.status = 'Revoked'
    persistInvitationDb()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/invitations/lookup`, async ({ request }) => {
    const { token } = await request.json().catch(() => ({}))
    const item = invitationDb().items.find((i) => i.token === token)
    if (!item) return problem(404, 'NOT_FOUND', 'Invitation not found')
    const { id, type, ownerName, vaultName, status, expiresAt } = view(item)
    return HttpResponse.json({ id, type, ownerName, vaultName, maskedEmail: masked(item.email), status, expiresAt })
  }),

  http.get(`${API}/invitations`, ({ request }) => {
    const user = userFromRequest(request)
    if (!user) return unauthorized()
    return HttpResponse.json(invitationDb().items.filter((i) => i.email === user.email.toLowerCase() && statusOfInvitation(i) === 'Pending').map(view))
  }),

  http.post(`${API}/invitations/:id/accept`, ({ request, params }) => {
    const { user, item, err } = myInvitation(request, params.id)
    if (err) return err
    const vault = vaultOf(item.vaultId)
    const record = ownerDb().executors[vault.id] || { current: null, history: [] }
    if (record.current) return problem(409, 'EXECUTOR_ALREADY_ASSIGNED', 'Vault already has an executor')
    item.status = 'Accepted'
    item.respondedAt = new Date().toISOString()
    record.current = { id: String(9000 + item.id), userId: user.id, fullName: user.fullName, status: 'Active', method: 'OwnerNominated', assignedAt: item.respondedAt }
    ownerDb().executors[vault.id] = record
    if (!user.roles.includes('Executor')) user.roles.push('Executor')
    persist()
    persistInvitationDb()
    return HttpResponse.json({ invitationId: item.id, status: 'Accepted', vaultId: Number(vault.id), vaultName: vault.name, executorAssignmentId: 9000 + item.id })
  }),

  http.post(`${API}/invitations/:id/decline`, ({ request, params }) => {
    const { item, err } = myInvitation(request, params.id)
    if (err) return err
    item.status = 'Declined'
    item.respondedAt = new Date().toISOString()
    persistInvitationDb()
    return HttpResponse.json({ invitationId: item.id, status: 'Declined', vaultId: Number(item.vaultId), vaultName: vaultOf(item.vaultId)?.name ?? '' })
  }),
]
