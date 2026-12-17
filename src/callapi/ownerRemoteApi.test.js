import { describe, expect, it, vi } from 'vitest'
import deployed from '../test/fixtures/ownerApiOperations.json'
import { createDeployedOwnerApi, ownerApiBase, assertRemoteOwnerSession } from './ownerRemoteApi'

const page = items => ({ items, page: 1, pageSize: 20, totalCount: items.length })
function setup(response) {
  const request = vi.fn(async (method, path) => {
    const route = path.replace(/\/\d+(?=\/|$)/g, '/{id}')
    const exists = Object.keys(deployed.paths).some(key => key.replace(/\/\{[^}]+\}/g, '/{id}') === '/api/v1' + route && deployed.paths[key][method])
    expect(exists, `${method} ${path} must be deployed`).toBe(true)
    return typeof response === 'function' ? response(method, path) : response
  })
  return { api: createDeployedOwnerApi(request), request }
}

describe('Deployed Owner contract adapter — local fixtures, no live mutations', () => {
  it('normalizes the /api/v1 namespace once and rejects mock/missing sessions without claiming JWT validation', () => {
    expect(ownerApiBase('/api')).toBe('/api/v1')
    expect(ownerApiBase('/api/v1/')).toBe('/api/v1')
    expect(ownerApiBase('https://example.test/api/v1')).toBe('https://example.test/api/v1')
    expect(() => assertRemoteOwnerSession(null)).toThrow()
    expect(() => assertRemoteOwnerSession('mock-access-fixture')).toThrow()
    expect(() => assertRemoteOwnerSession('header.payload.signature')).not.toThrow()
  })
  it('converts integer IDs and active-only asset DTOs without exposing secret/instruction payloads', async () => {
    const { api } = setup(page([{ id: 4, vaultId: 2, name: 'Metadata', hasSecret: true, allocatedPercentage: 100 }]))
    const result = await api.assets('2', { page: 1, pageSize: 20 })
    expect(result.items[0]).toMatchObject({ id: '4', vaultId: '2', status: 'Active', hasSecret: true })
    expect(result.items[0]).not.toHaveProperty('secret')
    expect(result.items[0]).not.toHaveProperty('handoverInstructions')
  })
  it('whitelists metadata writes, sends numeric percentages and retains absent secrets instead of clearing them', async () => {
    const { api, request } = setup({ id: 4, vaultId: 2 })
    await api.updateAsset('2', '4', { name: 'Metadata', category: 'BankAccount', description: '', version: 'version', secret: {}, ownerId: 99, status: 'Active' })
    expect(request.mock.calls[0][2]).toEqual({ name: 'Metadata', category: 'BankAccount', description: '', version: 'version', secret: {} })
    request.mockResolvedValueOnce({ allocationId: 6, beneficiaryId: 8, percentage: 33.33 })
    await api.allocate('2', '4', { email: 'synthetic@example.test', percentage: '33.33' })
    expect(request.mock.calls[1][2].percentage).toBe(33.33)
    await expect(api.allocate('2', '4', { email: 'synthetic@example.test', percentage: '33.333' })).rejects.toThrow()
  })
  it('flattens actual allocation groups into the existing matrix with exact hundredths', async () => {
    const { api } = setup({ vaultId: 2, assets: [{ assetId: 4, allocations: [{ allocationId: 6, beneficiaryId: 8, beneficiaryName: 'Synthetic', beneficiaryEmail: 'synthetic@example.test', percentage: 33.33, version: 'v' }] }] })
    expect((await api.allocations('2')).items[0]).toMatchObject({ id: '6', userId: '8', assetId: '4', points: 3333, fullName: 'Synthetic' })
  })
  it('maps document arrays and deployed multipart field names', async () => {
    const { api, request } = setup([{ id: 5, assetId: 4, fileName: 'synthetic.txt', sizeBytes: 4, uploadedAt: '2026-12-03T00:00:00Z' }])
    expect((await api.documents('2', '4')).items[0]).toMatchObject({ id: '5', name: 'synthetic.txt', size: 4 })
    request.mockResolvedValueOnce({ id: 5, assetId: 4, fileName: 'synthetic.txt', sizeBytes: 4 })
    await api.upload('2', '4', new File(['test'], 'synthetic.txt'), 'Other', { signal: 'signal' })
    expect([...request.mock.calls[1][2].keys()]).toEqual(['File', 'DocumentType'])
    expect(request.mock.calls[1][3].signal).toBe('signal')
  })
  it('maps executor, audit and case DTOs and derives only supplied case timestamps', async () => {
    const executor = setup({ current: { assignmentId: 1, executorId: 3, executorName: 'Synthetic executor', status: 'PendingAcceptance' }, history: [] })
    expect((await executor.api.executor('2')).current).toMatchObject({ userId: '3', fullName: 'Synthetic executor' })
    const audit = setup(page([{ id: 1, timestamp: '2026-12-03T00:00:00Z', action: 'View', entityType: 'Asset', entityId: 4, result: 'Success', actorName: 'Synthetic' }]))
    expect((await audit.api.accessLog('2', { from: '2026-12-01T00:00:00Z', page: 1 } )).items[0]).toMatchObject({ occurredAt: '2026-12-03T00:00:00Z', outcome: 'Success', actorName: 'Synthetic' })
    const cases = setup(page([{ id: 7, vaultId: 2, status: 'Pending_Legal', initiatedAt: '2026-12-03T00:00:00Z', submittedAt: null, completedAt: null }]))
    expect((await cases.api.cases()).items[0].createdAt).toBe('2026-12-03T00:00:00Z')
    const timeline = setup([{ historyId: 1, action: 'OpenPendingExecutor', occurredAt: '2026-01-01' }])
    expect((await timeline.api.timeline('7')).events).toHaveLength(1)
  })
  it('never calls the nonexistent activation operation', async () => {
    const { api, request } = setup({})
    await expect(api.activateVault('2')).rejects.toMatchObject({ code: 'OWNER_CAPABILITY_UNAVAILABLE' })
    expect(request).not.toHaveBeenCalled()
  })
  it('filters metadata across real paged reads without sending unsupported search/category query keys', async () => {
    const { api, request } = setup(() => page([{ id: 4, vaultId: 2, name: 'Bank metadata', category: 'BankAccount' }, { id: 5, vaultId: 2, name: 'Other', category: 'Other' }]))
    expect((await api.assets('2', { search: 'bank', category: 'BankAccount', page: 1, pageSize: 20 })).totalCount).toBe(1)
    expect(request.mock.calls[0][3].params).toEqual({ Page: 1, PageSize: 100 })
  })
  it('preserves authorized profile data and never fills an unknown 2FA state with false', async () => {
    const { api } = setup({ id: 9, email: 'synthetic@example.test', twoFactorEnabled: true, twoFactorMethod: 'Totp' })
    expect(await api.profile()).toMatchObject({ id: '9', twoFactorEnabled: true, twoFactorMethod: 'Totp' })
    expect((await setup({ id: 9 }).api.profile()).twoFactorEnabled).toBeUndefined()
  })
  it('does not turn an explicit unknown asset status into an editable Active asset', async () => {
    const { api } = setup(page([{ id: 4, vaultId: 2, status: null }]))
    expect((await api.assets('2')).items[0].status).toBeNull()
  })
  it('uses sourced life bounds and confirmed access-date query names', async () => {
    const { api, request } = setup(page([]))
    await expect(api.saveLife({ intervalDays: 6, graceDays: 30 })).rejects.toMatchObject({ status: 400 })
    await expect(api.saveLife({ intervalDays: 90, graceDays: 91 })).rejects.toMatchObject({ status: 400 })
    expect(request).not.toHaveBeenCalled()
    await api.accessLog('2', { page: 2, pageSize: 10, from: '2026-12-01T00:00:00Z', to: '2026-12-03T00:00:00Z', action: 'unsupported' })
    expect(request.mock.calls[0][3].params).toEqual({ Page: 2, PageSize: 10, From: '2026-12-01T00:00:00Z', To: '2026-12-03T00:00:00Z' })
  })
  it('uses the real Proof of Life bounds and sends only the deployed settings DTO', async () => {
    const { api, request } = setup({ status: 'Active' })
    await expect(api.saveLife({ intervalDays: 29, graceDays: 30 })).rejects.toMatchObject({ status: 400 })
    await api.saveLife({ intervalDays: 365, graceDays: 90, version: 'demo-version' })
    expect(request).toHaveBeenCalledExactlyOnceWith('put', '/owner/proof-of-life/settings', { intervalDays: 365, graceDays: 90 })
  })
  it('does not silently create an asset when the caller attaches files to the JSON-only endpoint', async () => {
    const { api, request } = setup({ id: 4, vaultId: 2 })
    const input = { name: 'Test Asset', category: 'Other' }
    await expect(api.createAsset('2', input, { files: [{}] })).rejects.toMatchObject({ status: 400 })
    expect(request).not.toHaveBeenCalled()
    const signal = new AbortController().signal
    await api.createAsset('2', input, { signal })
    expect(request).toHaveBeenCalledExactlyOnceWith('post', '/vaults/2/assets', { name: 'Test Asset', category: 'Other', description: null }, { signal })
  })
  it('does not present unknown allocation or executor collections as confirmed empty', async () => {
    await expect(setup({ assets: [{ assetId: 4, totalPercentage: 100, allocations: null }] }).api.allocations('2')).rejects.toMatchObject({ code: 'OWNER_CONTRACT_MISMATCH' })
    await expect(setup({}).api.executor('2')).rejects.toMatchObject({ code: 'OWNER_CONTRACT_MISMATCH' })
    await expect(setup({ current: null, history: null }).api.executor('2')).rejects.toMatchObject({ code: 'OWNER_CONTRACT_MISMATCH' })
    expect(await setup({ current: null, history: [] }).api.executor('2')).toEqual({ current: null, history: [], pendingInvitation: null, latestInvitation: null })
  })
})
