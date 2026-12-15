import { beforeEach, describe, expect, it, vi } from 'vitest'
import { File as NodeFile } from 'node:buffer'
import axiosClient from './axiosClient'
import * as auth from './authApi'
import { ownerApi } from './ownerApi'
import { createDeployedOwnerApi } from './ownerRemoteApi'
import { DEMO_PASSWORD } from '../mocks/db'
import { ownerDb, resetOwnerDb } from '../mocks/ownerDb'
import { saveTokens } from '../utils/tokenStorage'

const raw = async (method, url, data, options) => (await axiosClient.request({ method, url, data, ...options })).data
const keys = value => Object.keys(value).sort()
const allocationKeys = ['allocationId', 'beneficiaryId', 'beneficiaryName', 'beneficiaryEmail', 'percentage', 'version'].sort()

beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD)
  saveTokens(tokens)
})

describe('Owner MSW emits the same wire DTOs used by the real adapter', () => {
  it('uses integer IDs and canonical metadata fields without exposing UI-only aliases', async () => {
    const vaults = await raw('get', '/vaults')
    const vault = vaults.items[0]
    expect(Number.isInteger(vault.id)).toBe(true)
    expect(keys(vault)).toEqual(['id', 'name', 'description', 'status', 'assetCount', 'createdAt', 'updatedAt', 'version'].sort())
    const assets = await raw('get', `/vaults/${vault.id}/assets`)
    expect(Number.isInteger(assets.items[0].id)).toBe(true)
    expect(keys(assets.items[0])).toEqual(['id', 'vaultId', 'name', 'category', 'description', 'hasSecret', 'allocatedPercentage', 'createdAt', 'updatedAt', 'version'].sort())
    const detail = await raw('get', `/vaults/${vault.id}/assets/${assets.items[0].id}`)
    expect(detail).toHaveProperty('allocations', [])
    expect(detail).toHaveProperty('handoverInstructions', null)
    expect(detail).not.toHaveProperty('secret')
  })

  it('returns one AllocationDto for an asset write, grouped vault allocations and an array for a bulk write', async () => {
    const vault = (await raw('get', '/vaults')).items[0]
    const asset = (await raw('get', `/vaults/${vault.id}/assets`)).items[0]
    const result = await raw('post', `/vaults/${vault.id}/assets/${asset.id}/allocations`, { email: 'beneficiary@example.com', percentage: 25 })
    expect(keys(result)).toEqual(allocationKeys)
    expect(Number.isInteger(result.allocationId)).toBe(true)
    const matrix = await raw('get', `/vaults/${vault.id}/allocations`)
    expect(keys(matrix)).toEqual(['assets', 'vaultId'])
    expect(keys(matrix.assets[0])).toEqual(['assetId', 'assetName', 'category', 'totalPercentage', 'allocations'].sort())
    const bulk = await raw('post', `/vaults/${vault.id}/beneficiary-allocations`, { email: 'verifier@example.com', percentage: 30 })
    expect(Array.isArray(bulk)).toBe(true)
    expect(keys(bulk[0])).toEqual(['allocation', 'assetId', 'assetName'])
    expect(keys(bulk[0].allocation)).toEqual(allocationKeys)
  })

  it('uses the canonical executor envelope and assignment DTO on list, nominate and revoke', async () => {
    const vault = (await raw('get', '/vaults')).items[0]
    const before = await raw('get', `/vaults/${vault.id}/executor`)
    expect(keys(before)).toEqual(['current', 'history', 'vaultId', 'vaultName'])
    const assignment = await raw('put', `/vaults/${vault.id}/executor`, { executorUserId: 2 })
    expect(assignment).toMatchObject({ vaultId: vault.id, executorId: 2, assignmentMethod: 'OwnerNominated', status: 'Pending' })
    expect(Number.isInteger(assignment.assignmentId)).toBe(true)
    expect(assignment).not.toHaveProperty('current')
    const after = await raw('delete', `/vaults/${vault.id}/executor`)
    expect(keys(after)).toEqual(['current', 'history', 'vaultId', 'vaultName'])
    expect(after.history[0].executorId).toBe(2)
  })

  it('accepts File/DocumentType multipart names and returns DocumentDto arrays and metadata', async () => {
    const vault = (await raw('get', '/vaults')).items[0]
    const asset = (await raw('get', `/vaults/${vault.id}/assets`)).items[0]
    const documents = `/vaults/${vault.id}/assets/${asset.id}/documents`
    expect(await raw('get', documents)).toEqual([])
    const BrowserFile = File
    vi.stubGlobal('File', NodeFile)
    let saved
    try {
      const form = new FormData()
      form.append('File', new BrowserFile(['%PDF-1.4\n'], 'synthetic.pdf', { type: 'application/pdf' }))
      form.append('DocumentType', 'Other')
      saved = await raw('post', documents, form)
    } finally { vi.unstubAllGlobals() }
    expect(saved).toMatchObject({ assetId: asset.id, fileName: 'synthetic.pdf', documentType: 'Other', sizeBytes: 9, contentType: 'application/pdf' })
    expect(Number.isInteger(saved.id)).toBe(true)
    expect(saved.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(saved).not.toHaveProperty('protection')
    expect(await raw('get', documents)).toEqual([saved])
  })
  it('returns only eligible candidate DTO fields and attributes automatic replacement to the system', async () => {
    const vault = await raw('post', '/vaults', { name: 'Synthetic executor contract' })
    const candidates = await raw('get', '/owner/executors/eligible', undefined, { params: { VaultId: vault.id } })
    expect(candidates.items.every(row => keys(row).join(',') === 'fullName,userId')).toBe(true)
    await raw('put', `/vaults/${vault.id}/executor`, { executorUserId: 2 })
    const replacement = await raw('delete', `/vaults/${vault.id}/executor`)
    expect(replacement.current).toMatchObject({ status: 'Pending', assignmentMethod: 'SystemRandom', assignedByUserId: null })
  })

  it('uses case/timeline DTOs and removes invented proof-of-life fields', async () => {
    const data = ownerDb(), vault = data.vaults.find(v => v.ownerId === 6)
    data.cases.push({ id: '20', ownerId: 6, vaultId: vault.id, vaultName: vault.name, status: 'Pending_Legal', createdAt: '2026-12-01T00:00:00Z', source: 'DeadManSwitch' })
    const cases = await raw('get', '/owner/handover-cases')
    expect(cases.items[0]).toMatchObject({ id: 20, vaultId: Number(vault.id), initiatedAt: '2026-12-01T00:00:00Z', requestType: 'DeadManSwitch', submittedAt: null, completedAt: null })
    expect(cases.items[0]).not.toHaveProperty('ownerId')
    const timeline = await raw('get', '/handover-cases/20/timeline')
    expect(Array.isArray(timeline)).toBe(true)
    expect(timeline[0]).toHaveProperty('historyId')
    expect(timeline[0]).toHaveProperty('action')
    const life = await raw('get', '/owner/proof-of-life')
    expect(keys(life)).toEqual(['intervalDays', 'graceDays', 'lastConfirmedAt', 'nextDueAt', 'status'].sort())
    const confirmed = await raw('post', '/owner/proof-of-life/confirm')
    expect(keys(confirmed)).toEqual(keys(life))
  })

  it('normalizes all read DTOs through the exact same adapter in Mock and Real modes', async () => {
    const equivalentReal = createDeployedOwnerApi(raw)
    const vault = (await ownerApi.vaults()).items[0]
    const asset = (await ownerApi.assets(vault.id)).items[0]
    for (const [method, args] of [['vaults', []], ['vault', [vault.id]], ['assets', [vault.id]], ['asset', [vault.id, asset.id]], ['allocations', [vault.id]], ['executor', [vault.id]], ['candidates', [vault.id]], ['documents', [vault.id, asset.id]], ['cases', []], ['profile', []], ['activity', []], ['accessLog', [vault.id]], ['readiness', [vault.id]], ['beneficiaries', [vault.id]], ['secret', [vault.id, asset.id]]]) {
      expect(await ownerApi[method](...args), method).toEqual(await equivalentReal[method](...args))
    }
  })

  it('returns the Backend business-error status and ProblemResponse for an allocation exceeding 100%', async () => {
    const vault = (await raw('get', '/vaults')).items[0]
    const asset = (await raw('get', `/vaults/${vault.id}/assets`)).items[0]
    const endpoint = `/vaults/${vault.id}/assets/${asset.id}/allocations`
    await raw('post', endpoint, { email: 'beneficiary@example.com', percentage: 70 })
    const response = await axiosClient.post(endpoint, { email: 'verifier@example.com', percentage: 40 }, { validateStatus: () => true })
    expect(response.status).toBe(422)
    expect(response.headers['content-type']).toContain('application/problem+json')
    expect(response.data).toMatchObject({ status: 422, code: 'ALLOCATION_EXCEEDS_100' })
    expect(response.data).toHaveProperty('detail')
  })
})
