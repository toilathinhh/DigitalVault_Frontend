import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDeployedOwnerApi } from './ownerRemoteApi'
import { ownerApi } from './ownerApi'
import * as auth from './authApi'
import { DEMO_PASSWORD } from '../mocks/db'
import { resetOwnerDb } from '../mocks/ownerDb'
import { saveTokens } from '../utils/tokenStorage'

describe('Owner completion real transport contracts — synthetic seam only', () => {
  it('requests dashboard, readiness, beneficiaries and secret from the dedicated endpoints', async () => {
    const request = vi.fn(async (_method, path) => path.endsWith('/beneficiaries') ? [] : path.endsWith('/secret') ? { secret: {} } : path.endsWith('/readiness') ? { vaultId: 2, isReady: false, items: [] } : { vaultCount: 0, assetCount: 0, beneficiaryCount: 0, openHandoverCases: 0, allocation: { fully: 0, partially: 0, unallocated: 0 }, executor: { vaultsWithExecutor: 0, vaultsWithoutExecutor: 0 }, proofOfLife: { intervalDays: 90, graceDays: 30, status: 'Active', lastConfirmedAt: null, nextDueAt: null } })
    const api = createDeployedOwnerApi(request)
    await api.dashboard('signal')
    await api.readiness('2', 'signal')
    await api.beneficiaries('2', 'signal')
    await api.secret('2', '4', 'signal')
    expect(request.mock.calls.map(([method, path]) => [method, path])).toEqual([
      ['get', '/owner/dashboard'], ['get', '/vaults/2/readiness'], ['get', '/vaults/2/beneficiaries'], ['get', '/vaults/2/assets/4/secret'],
    ])
    expect(request.mock.calls.every(call => call[3].signal === 'signal')).toBe(true)
  })

  it('keeps, replaces and clears the secret according to update DTO, without accepting extra fields', async () => {
    const request = vi.fn(async () => ({ id: 4, vaultId: 2 }))
    const api = createDeployedOwnerApi(request), base = { name: 'Synthetic', category: 'Other', version: 'version' }
    for (const extra of [{}, { secret: null }, { secret: { password: 'synthetic-only' } }, { secret: {} }]) {
      await api.updateAsset('2', '4', { ...base, ...extra, ownerId: 77 })
      expect(request.mock.lastCall[2]).toEqual({ ...base, description: null, ...extra })
    }
    await api.createAsset('2', { name: 'Synthetic', category: 'Other', secret: { login: 'synthetic-only' } })
    expect(request.mock.lastCall[2].secret).toEqual({ login: 'synthetic-only' })
  })

  it.each([
    Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`field${i}`, ''])),
    { ['k'.repeat(51)]: 'x' }, { ' ': 'x' }, { password: 'x'.repeat(4001) }, { password: 12 }, [],
  ])('rejects invalid secret dictionaries before transport without echoing their contents', async secret => {
    const request = vi.fn(), api = createDeployedOwnerApi(request)
    await expect(api.createAsset('2', { name: 'Synthetic', category: 'Other', secret })).rejects.toMatchObject({ status: 400 })
    expect(request).not.toHaveBeenCalled()
  })
})

describe('Owner mock follows current overview and secret contracts', () => {
  beforeEach(async () => {
    resetOwnerDb()
    const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD)
    saveTokens(tokens)
  })
  it('creates Active vaults and returns canonical readiness/beneficiary/dashboard shapes', async () => {
    const vault = await ownerApi.createVault({ name: 'Synthetic vault' })
    expect(vault.status).toBe('Active')
    expect(await ownerApi.readiness(vault.id)).toMatchObject({ vaultId: 10, isReady: false, items: expect.arrayContaining([expect.objectContaining({ code: 'HAS_EXECUTOR' })]) })
    expect(await ownerApi.beneficiaries(vault.id)).toEqual([])
    expect(await ownerApi.dashboard()).toMatchObject({ vaultCount: 2, assetCount: 1, beneficiaryCount: 0, executor: { vaultsWithExecutor: 0, vaultsWithoutExecutor: 2 } })
  })
  it('stores only synthetic secrets in mock memory and never returns them in metadata', async () => {
    const vault = (await ownerApi.vaults()).items[0]
    const asset = await ownerApi.createAsset(vault.id, { name: 'Synthetic secret', category: 'Other', secret: { password: 'synthetic-only-value' } })
    expect(asset.hasSecret).toBe(true)
    expect(JSON.stringify(await ownerApi.asset(vault.id, asset.id))).not.toContain('synthetic-only-value')
    expect(JSON.stringify(await ownerApi.assets(vault.id))).not.toContain('synthetic-only-value')
    expect(await ownerApi.secret(vault.id, asset.id)).toEqual({ secret: { password: 'synthetic-only-value' } })
    const updated = await ownerApi.updateAsset(vault.id, asset.id, { ...asset, secret: {} })
    expect(updated.hasSecret).toBe(false)
    expect(await ownerApi.secret(vault.id, asset.id)).toEqual({ secret: {} })
    expect(JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } })).not.toContain('synthetic-only-value')
  })
  it('preserves every contract-valid dictionary field through the actual Axios wire transport', async () => {
    const vault = (await ownerApi.vaults()).items[0]
    const secret = Object.fromEntries([['constructor', 'synthetic-constructor'], ['prototype', 'synthetic-prototype'], ['__proto__', 'synthetic-proto'], ['ordinary', 'synthetic-ordinary']])
    const asset = await ownerApi.createAsset(vault.id, { name: 'Dictionary transport fixture', category: 'Other', secret })
    expect(await ownerApi.secret(vault.id, asset.id)).toEqual({ secret })
    const updated = await ownerApi.updateAsset(vault.id, asset.id, { name: asset.name, category: asset.category, version: asset.version, secret: { constructor: 'synthetic-replacement' } })
    expect(updated.hasSecret).toBe(true)
    expect(await ownerApi.secret(vault.id, asset.id)).toEqual({ secret: { constructor: 'synthetic-replacement' } })
  })
})
