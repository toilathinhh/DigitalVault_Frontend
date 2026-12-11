import { DEMO_PASSWORD } from '../mocks/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { File as NodeFile } from 'node:buffer'
import * as auth from './authApi'
import { saveTokens } from '../utils/tokenStorage'
import { ownerDb, resetOwnerDb } from '../mocks/ownerDb'
import { ownerApi } from './ownerApi'

async function login(email = 'multi@example.com') {
  const result = await auth.login(email, DEMO_PASSWORD)
  saveTokens(result.tokens || await auth.verifyTwoFactor(result.challenge.challengeId, '123456'))
}
beforeEach(async () => { resetOwnerDb(); await login() })

describe('Owner API with MSW — shared Backend contract and normalizer', () => {
  it('isolates both owners after the shared mock user model changed to id', async () => {
    const mine = (await ownerApi.vaults()).items[0]
    await login('owner@example.com')
    const other = (await ownerApi.vaults()).items[0]
    expect(other.id).not.toBe(mine.id)
    await expect(ownerApi.updateVault(mine.id, { name: 'Forbidden', version: mine.version })).rejects.toMatchObject({ status: 404 })
    await login()
    await expect(ownerApi.vault(other.id)).rejects.toMatchObject({ status: 404 })
    expect((await ownerApi.vault(mine.id)).name).toBe(mine.name)
  })
  it('rejects foreign, expired, reused and state-conflicting halt attempts', async () => {
    const caseId = ownerDb().cases[0].id
    await ownerApi.requestHaltOtp()
    await expect(ownerApi.haltCase(caseId, { reason: 'Still active', otpCode: '123456' })).rejects.toMatchObject({ status: 404 })
    await login('owner@example.com')
    await ownerApi.requestHaltOtp()
    ownerDb().haltChallenges[1].expiresAt = '2000-01-01T00:00:00Z'
    await expect(ownerApi.haltCase(caseId, { reason: 'Still active', otpCode: '123456' })).rejects.toMatchObject({ code: 'INVALID_OTP' })
    await ownerApi.requestHaltOtp()
    await ownerApi.haltCase(caseId, { reason: 'Still active', otpCode: '123456' })
    expect(ownerDb().haltChallenges[1]).toBeUndefined()
    await expect(ownerApi.haltCase(caseId, { reason: 'Again', otpCode: '123456' })).rejects.toMatchObject({ status: 409 })
  })
  it('keeps versioned instruction text out of list responses and rejects stale writes', async () => {
    const v = (await ownerApi.vaults()).items[0], a = (await ownerApi.assets(v.id)).items[0]
    const updated = await ownerApi.saveAssetInstructions(v.id, a.id, { instructions: 'Synthetic instruction text', version: a.version })
    expect(updated.handoverInstructions).toBe('Synthetic instruction text')
    expect(JSON.stringify(await ownerApi.assets(v.id))).not.toContain('Synthetic instruction text')
    await expect(ownerApi.saveAssetInstructions(v.id, a.id, { instructions: 'Stale', version: a.version })).rejects.toMatchObject({ status: 409 })
    expect((await ownerApi.asset(v.id, a.id)).version).toBe(updated.version)
  })
  it('rejects mutations of an asset with an unknown state', async () => {
    const vault = (await ownerApi.vaults()).items[0], asset = (await ownerApi.assets(vault.id)).items[0]
    ownerDb().assets.find(a => a.id === asset.id).status = 'FutureState'
    await expect(ownerApi.updateAsset(vault.id, asset.id, { name: 'Forbidden', version: asset.version })).rejects.toMatchObject({ status: 409 })
    await expect(ownerApi.removeAsset(vault.id, asset.id)).rejects.toMatchObject({ status: 409 })
    await expect(ownerApi.allocate(vault.id, asset.id, { email: 'beneficiary@example.com', percentage: '100' })).rejects.toMatchObject({ status: 409 })
  })
  it('rejects a bulk allocation atomically when one affected asset would exceed 100%', async () => {
    const vault = (await ownerApi.vaults()).items[0], first = (await ownerApi.assets(vault.id)).items[0]
    const second = await ownerApi.createAsset(vault.id, { name: 'Second', category: 'Other' })
    await ownerApi.allocate(vault.id, first.id, { email: 'beneficiary@example.com', percentage: '60' })
    await expect(ownerApi.allocateVault(vault.id, { email: 'executor@example.com', percentage: '50' })).rejects.toMatchObject({ status: 422 })
    const rows = (await ownerApi.allocations(vault.id)).items
    expect(rows).toHaveLength(1)
    expect(rows.some(a => a.assetId === second.id)).toBe(false)
  })
  it('scopes resources to the authenticated owner and hides foreign IDs as 404', async () => {
    const list = await ownerApi.vaults()
    expect(list.items).toHaveLength(1)
    expect(list.items[0].name).toBe('Kho cá nhân')
    await expect(ownerApi.vault('1')).rejects.toMatchObject({ status: 404 })
    await login('beneficiary@example.com')
    await expect(ownerApi.vaults()).rejects.toMatchObject({ status: 403 })
  })
  it('creates, edits and soft-deletes metadata, rejects stale version and never returns secrets', async () => {
    const vault = await ownerApi.createVault({ name: 'Kho kiểm thử', description: '' })
    const asset = await ownerApi.createAsset(vault.id, { name: 'Tài khoản mẫu', category: 'BankAccount', description: '' })
    expect(asset.name).toBe('Tài khoản mẫu')
    expect(JSON.stringify(await ownerApi.assets(vault.id))).not.toMatch(/password|secretValue|privateKey/)
    const updated = await ownerApi.updateAsset(vault.id, asset.id, { name: 'Tên mới', category: 'BankAccount', description: '', version: asset.version })
    await expect(ownerApi.updateAsset(vault.id, asset.id, { name: 'Stale', version: asset.version })).rejects.toMatchObject({ status: 409 })
    expect(updated.name).toBe('Tên mới')
    await ownerApi.removeAsset(vault.id, asset.id)
    expect((await ownerApi.assets(vault.id)).items).toHaveLength(0)
  })
  it('updates vault metadata with a version and hides a removed vault', async () => {
    const created = await ownerApi.createVault({ name: 'Temporary vault' })
    const updated = await ownerApi.updateVault(created.id, { name: 'Updated vault', version: created.version })
    expect(updated.name).toBe('Updated vault')
    await expect(ownerApi.updateVault(created.id, { name: 'Stale', version: created.version })).rejects.toMatchObject({ status: 409 })
    await ownerApi.removeVault(created.id)
    await expect(ownerApi.vault(created.id)).rejects.toMatchObject({ status: 404 })
    expect((await ownerApi.vaults()).items.some(v => v.id === created.id)).toBe(false)
  })
  it('updates and revokes allocations without losing other beneficiaries or accepting a stale version', async () => {
    const vault = (await ownerApi.vaults()).items[0], asset = (await ownerApi.assets(vault.id)).items[0]
    const first = (await ownerApi.allocate(vault.id, asset.id, { email: 'beneficiary@example.com', percentage: '60' })).items[0]
    await ownerApi.allocate(vault.id, asset.id, { email: 'executor@example.com', percentage: '40' })
    await expect(ownerApi.updateAllocation(vault.id, first.id, { percentage: '60.01', version: first.version })).rejects.toMatchObject({ status: 422 })
    const updated = await ownerApi.updateAllocation(vault.id, first.id, { percentage: '50', version: first.version })
    expect(updated.percentage).toBe(50)
    await expect(ownerApi.updateAllocation(vault.id, first.id, { percentage: '40', version: first.version })).rejects.toMatchObject({ status: 409 })
    await ownerApi.revokeAllocation(vault.id, first.id)
    const list = await ownerApi.allocations(vault.id)
    expect(list.items).toHaveLength(1)
    expect(list.items[0].email).toBe('executor@example.com')
  })
  it('validates email and allocation totals while readiness remains advisory and executor nomination is explicit', async () => {
    const vault = (await ownerApi.vaults()).items[0]
    const asset = (await ownerApi.assets(vault.id)).items[0]
    await expect(ownerApi.allocate(vault.id, asset.id, { email: 'multi@example.com', percentage: '10' })).rejects.toMatchObject({ status: 422 })
    await expect(ownerApi.allocate(vault.id, asset.id, { email: 'missing@example.test', percentage: '10' })).rejects.toMatchObject({ status: 422 })
    const results = await Promise.allSettled([
      ownerApi.allocate(vault.id, asset.id, { email: 'beneficiary@example.com', percentage: '60' }),
      ownerApi.allocate(vault.id, asset.id, { email: 'executor@example.com', percentage: '60' }),
    ])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.find(r => r.status === 'rejected').reason.status).toBe(422)
    await ownerApi.allocate(vault.id, asset.id, { email: 'verifier@example.com', percentage: '40' })
    expect((await ownerApi.readiness(vault.id)).isReady).toBe(false)
    await ownerApi.nominate(vault.id, 202)
    expect((await ownerApi.readiness(vault.id)).isReady).toBe(true)
    const assignment = await ownerApi.executor(vault.id)
    expect(assignment.current.method).toBe('OwnerNominated')
    expect(JSON.stringify(assignment)).not.toMatch(/email|phone/)
  })
  it('confirms life using server response dates and rejects invalid settings', async () => {
    await expect(ownerApi.saveLife({ intervalDays: -1, graceDays: 30 })).rejects.toMatchObject({ status: 400 })
    await expect(ownerApi.saveLife({ intervalDays: 29, graceDays: 30 })).rejects.toMatchObject({ status: 400 })
    await expect(ownerApi.saveLife({ intervalDays: 90, graceDays: 91 })).rejects.toMatchObject({ status: 400 })
    await ownerApi.saveLife({ intervalDays: 60, graceDays: 15 })
    await ownerApi.confirmLife()
    const life = await ownerApi.life()
    expect(life.status).toBe('Active')
    expect(new Date(life.nextDueAt) - new Date(life.lastConfirmedAt)).toBe(60 * 86400000)
    expect(life).not.toHaveProperty('responseDeadlineAt')
  })
  it('reads only the authenticated owner secret without an OTP halt request and hides foreign resources', async () => {
    const vault = (await ownerApi.vaults()).items[0]
    const asset = (await ownerApi.assets(vault.id)).items[0]
    expect(await ownerApi.secret(vault.id, asset.id)).toEqual({ secret: {} })
    await login('owner@example.com')
    await expect(ownerApi.secret(vault.id, asset.id)).rejects.toMatchObject({ status: 404 })
  })
  it('excludes revoked executors permanently and leaves assignment unchanged when no replacement exists', async () => {
    const vault = (await ownerApi.vaults()).items[0]
    const asset = (await ownerApi.assets(vault.id)).items[0]
    await ownerApi.allocate(vault.id, asset.id, { email: 'beneficiary@example.com', percentage: '100' })
    await ownerApi.nominate(vault.id, 2)
    ownerDb().vaults.find(v => v.id === vault.id).status = 'Active'
    const original = (await ownerApi.executor(vault.id)).current.userId
    await ownerApi.revokeExecutor(vault.id)
    const replacement = await ownerApi.executor(vault.id)
    expect(replacement.current.userId).not.toBe(original)
    expect((await ownerApi.candidates(vault.id)).items.map(u => u.userId)).not.toContain(original)
    await expect(ownerApi.revokeExecutor(vault.id)).rejects.toMatchObject({ status: 422 })
    expect((await ownerApi.executor(vault.id)).current.id).toBe(replacement.current.id)
  })
  it('rejects executor-beneficiary conflicts and excludes revoked candidates from a new nomination', async () => {
    const vault = (await ownerApi.vaults()).items[0]
    const asset = (await ownerApi.assets(vault.id)).items[0]
    await ownerApi.nominate(vault.id, 2)
    await expect(ownerApi.allocate(vault.id, asset.id, { email: 'executor@example.com', percentage: '100' })).rejects.toMatchObject({ status: 422 })
    await ownerApi.allocate(vault.id, asset.id, { email: 'beneficiary@example.com', percentage: '100' })
    ownerDb().executors[vault.id].history.push({ userId: 2, status: 'Revoked' })
    await expect(ownerApi.nominate(vault.id, 2)).rejects.toMatchObject({ status: 422 })
    expect((await ownerApi.vault(vault.id)).status).toBe('Draft')
  })
  it('keeps the seeded open case in a locked vault and rejects its mutations', async () => {
    await login('owner@example.com')
    const record = (await ownerApi.cases()).items[0]
    const vault = await ownerApi.vault(record.vaultId)
    expect(vault.status).toBe('UnderHandover')
    await expect(ownerApi.updateVault(vault.id, { name: 'Blocked', version: vault.version })).rejects.toMatchObject({ status: 409 })
    await expect(ownerApi.createAsset(vault.id, { name: 'Blocked', category: 'Other' })).rejects.toMatchObject({ status: 409 })
    await expect(ownerApi.removeVault(vault.id)).rejects.toMatchObject({ status: 409 })
  })
  it('validates uploaded bytes and scopes document downloads to their asset and owner', async () => {
    // Undici parses multipart into its native File realm; Axios still sends jsdom FormData.
    const BrowserFile = File
    vi.stubGlobal('File', NodeFile)
    try {
    const vault = (await ownerApi.vaults()).items[0]
    const asset = (await ownerApi.assets(vault.id)).items[0]
    await expect(ownerApi.upload(vault.id, asset.id, new BrowserFile(['fake'], 'spoof.pdf', { type: 'application/pdf' }), 'Will')).rejects.toMatchObject({ status: 415 })
    const uploaded = await ownerApi.upload(vault.id, asset.id, new BrowserFile(['%PDF-1.7\nsynthetic test'], 'test.pdf', { type: 'application/pdf' }), 'Will')
    const list = await ownerApi.documents(vault.id, asset.id)
    expect(list.items[0].id).toBe(uploaded.id)
    expect(JSON.stringify(list)).not.toMatch(/storageKey|content"/)
    expect((await ownerApi.download(vault.id, asset.id, uploaded.id)).size).toBeGreaterThan(0)
    const another = await ownerApi.createAsset(vault.id, { name: 'Other asset', category: 'Other' })
    await expect(ownerApi.download(vault.id, another.id, uploaded.id)).rejects.toMatchObject({ status: 404 })
    await login('owner@example.com')
    await expect(ownerApi.download(vault.id, asset.id, uploaded.id)).rejects.toMatchObject({ status: 404 })
    } finally { vi.unstubAllGlobals() }
  })
})
