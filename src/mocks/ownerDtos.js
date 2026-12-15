import { ownerDb } from './ownerDb'
import { db } from './db'

// MSW stores synthetic records in memory; only Backend DTOs cross the HTTP boundary.
const numberId = value => {
  if (value == null) return null
  if (/^[1-9]\d*$/.test(String(value))) return Number(value)
  const store = ownerDb()
  store.wireIds ||= new Map()
  if (!store.wireIds.has(value)) store.wireIds.set(value, 100000 + store.wireIds.size)
  return store.wireIds.get(value)
}
const paging = (value, project) => ({ items: value.items.map(project), page: value.page, pageSize: value.pageSize, totalCount: value.totalCount })
const vault = (row, detail = false) => ({ id: numberId(row.id), name: row.name, description: row.description || null, status: row.status, assetCount: ownerDb().assets.filter(a => a.vaultId === row.id && a.status === 'Active').length, createdAt: row.createdAt || row.updatedAt, updatedAt: row.updatedAt, version: row.version, ...(detail ? { handoverInstructions: row.handoverInstructions ?? null } : {}) })
const allocation = row => ({ allocationId: numberId(row.allocationId ?? row.id), beneficiaryId: numberId(row.beneficiaryId ?? row.userId), beneficiaryName: row.beneficiaryName ?? row.fullName, beneficiaryEmail: row.beneficiaryEmail ?? row.email, percentage: row.percentage ?? row.points / 100, version: row.version })
const asset = (row, detail = false) => ({ id: numberId(row.id), vaultId: numberId(row.vaultId), name: row.name, category: row.category, description: row.description || null, hasSecret: row.hasSecret, allocatedPercentage: ownerDb().allocations.filter(a => a.assetId === row.id && a.status === 'Active').reduce((sum, a) => sum + a.points / 100, 0), createdAt: row.createdAt || row.updatedAt, updatedAt: row.updatedAt, version: row.version, ...(detail ? { allocations: ownerDb().allocations.filter(a => a.assetId === row.id && a.status === 'Active').map(allocation), handoverInstructions: row.handoverInstructions ?? null } : {}) })
const document = row => ({ id: numberId(row.id), assetId: numberId(row.assetId), fileName: row.name, documentType: row.documentType, contentType: row.contentType, sizeBytes: row.size, sha256: row.sha256, uploadedAt: row.createdAt })
const assignment = (row, parentVault) => row == null ? null : ({ assignmentId: numberId(row.id), vaultId: numberId(parentVault.id), vaultName: parentVault.name, ownerId: parentVault.ownerId, ownerName: db().users.find(user => user.id === parentVault.ownerId)?.fullName, executorId: numberId(row.userId), executorName: row.fullName, status: row.status, assignmentMethod: row.method, candidatePoolSize: null, assignedByUserId: row.method === 'OwnerNominated' ? parentVault.ownerId : null, assignedAt: row.assignedAt ?? parentVault.updatedAt, acceptDeadline: row.acceptDeadline ?? null, respondedAt: row.respondedAt ?? null, endedAt: row.endedAt ?? null, endReason: row.endReason ?? null })
const executor = (value, parentVault) => ({ vaultId: numberId(parentVault.id), vaultName: parentVault.name, pendingInvitation: value.pendingInvitation ?? null, latestInvitation: value.latestInvitation ?? null, current: assignment(value.current, parentVault), history: value.history.map(row => assignment(row, parentVault)) })
const life = row => ({ intervalDays: row.intervalDays, graceDays: row.graceDays, lastConfirmedAt: row.lastConfirmedAt, nextDueAt: row.nextDueAt, status: row.status })
const caseRow = row => ({ id: numberId(row.id), vaultId: numberId(row.vaultId), vaultName: row.vaultName, status: row.status, requestType: row.requestType || (row.source === 'ProofOfLifeOverdue' ? 'DeadManSwitch' : row.source) || 'Manual', initiatedAt: row.createdAt, submittedAt: row.submittedAt ?? null, completedAt: row.completedAt ?? null })
const audit = row => ({ id: numberId(row.id), timestamp: row.timestamp || row.occurredAt, action: row.action, entityType: row.entityType ?? null, entityId: numberId(row.entityId), result: row.result || row.outcome, ipAddress: row.ipAddress ?? null, entityName: row.entityName || row.resourceName || null })
const access = row => ({ id: numberId(row.id), timestamp: row.timestamp || row.occurredAt, action: row.action, entityType: row.entityType ?? null, entityId: numberId(row.entityId), result: row.result || row.outcome, actorUserId: numberId(row.actorUserId), actorName: row.actorName ?? null, entityName: row.entityName ?? null })

export function ownerWireDto(parts, method, value) {
  const route = parts.join('/')
  if (route === 'owner/dashboard') return { ...value, proofOfLife: life(value.proofOfLife) }
  if (route.startsWith('owner/proof-of-life')) return life(value)
  if (route === 'owner/handover-cases') return paging(value, caseRow)
  if (route === 'owner/executors/eligible') return paging(value, row => ({ userId: numberId(row.userId), fullName: row.fullName }))
  if (parts[0] === 'owner' && parts[1] === 'handover-cases' && parts[3] === 'halt') return { ...value, caseId: numberId(value.caseId), vaultId: numberId(value.vaultId) }
  if (parts[0] === 'handover-cases' && parts[2] === 'timeline') return value.events.map((row, index) => ({ historyId: index + 1, fromStatus: row.fromStatus ?? null, toStatus: row.toStatus, action: row.label, actorRole: null, actorName: null, reason: null, occurredAt: row.occurredAt }))
  if (route === 'me/activity') return paging(value, audit)
  if (parts[0] === 'owner' && parts[1] === 'vaults' && parts[3] === 'access-log') return paging(value, access)
  if (parts[0] !== 'vaults') return value
  if (parts.length === 1) return method === 'GET' ? paging(value, row => vault(row)) : vault(value)
  if (parts.length === 2 || parts[2] === 'handover-instructions') return vault(value, true)
  if (parts[2] === 'readiness') return { ...value, vaultId: numberId(value.vaultId) }
  if (parts[2] === 'executor') {
    const parentVault = ownerDb().vaults.find(v => v.id === parts[1])
    return method === 'PUT' ? assignment(value.current, parentVault) : executor(value, parentVault)
  }
  if (parts[2] === 'allocations') return method === 'GET' ? { vaultId: numberId(value.vaultId), assets: value.assets.map(row => ({ assetId: numberId(row.assetId), assetName: row.assetName, category: row.category, totalPercentage: row.totalPercentage, allocations: row.allocations.map(allocation) })) } : allocation(value)
  if (parts[2] === 'beneficiary-allocations') return value.items.map(row => ({ assetId: numberId(row.assetId), assetName: ownerDb().assets.find(a => a.id === row.assetId).name, allocation: allocation(row) }))
  if (parts[2] !== 'assets') return value
  if (parts.length === 3) return method === 'GET' ? paging(value, row => asset(row)) : asset(value, true)
  if (parts.length === 4 || parts[4] === 'handover-instructions') return asset(value, true)
  if (parts[4] === 'allocations') return allocation(value.items[0])
  if (parts[4] === 'documents') return method === 'GET' ? value.items.map(document) : document(value)
  return value
}
