import { File } from 'node:buffer'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockOwnerService } from './mock'
import { createRemoteOwnerService, OWNER_OPERATIONS } from './contract'
import { loadOwnerScenario } from './scenarios'
import { normalizeRole, sortRoles } from '../../utils/roleRoutes'

const DAY = 86400000
let user, api, demo, notices, revision
beforeEach(() => {
  user = { id: 51, roles: ['USER'], email: 'owner@demo.test', fullName: 'Chủ kho', status: 'ACTIVE', emailVerified: true }
  notices = []
  revision = 0
  const mock = createMockOwnerService({
    getIdentity: () => user, getSessionRevision: () => revision,
    onNotification: (userId, notice) => notices.push({ userId, ...notice }),
    initialTime: Date.UTC(2026, 11, 14),
  })
  api = mock.service; demo = mock.demo
})
const vault = async () => (await api.vaults()).items[0]
const version = async () => (await vault()).version
const assetInput = async () => ({ name: 'Tài sản', category: 'BankAccount', provider: 'Mô phỏng', maskedIdentifier: '•••• 1234', handoverInstructions: 'Liên hệ đơn vị cung cấp.', secret: { confidentialContent: 'FAKE_ONLY_SECRET' }, vaultVersion: await version() })
const invite = async (kind, assetId, email = 'recipient@demo.test') => api.invite((await vault()).id, { kind, assetId, email, version: await version() })
async function caseScenario(scenario = 'case') { await loadOwnerScenario(api, demo, scenario); return (await api.caseOptions()).items[0] }

describe('proposed Owner mock contract', () => {
  it('implements the same operations as the unavailable remote adapter, without requests or fallback', async () => {
    expect(Object.keys(api).sort()).toEqual([...OWNER_OPERATIONS].sort())
    const fetch = vi.spyOn(globalThis, 'fetch')
    const remote = createRemoteOwnerService()
    for (const op of OWNER_OPERATIONS) await expect(remote[op]()).rejects.toMatchObject({ code: 'OWNER_UNAVAILABLE', status: 503 })
    expect(fetch).not.toHaveBeenCalled(); fetch.mockRestore()
  })
  it('starts empty, creates DRAFT, prevents a second vault and rejects invalid names', async () => {
    expect((await api.vaults()).items).toEqual([])
    await expect(api.createVault({ name: ' ' })).rejects.toMatchObject({ code: 'OWNER_VALIDATION' })
    const v = await api.createVault({ name: 'Kho' })
    expect(v.status).toBe('DRAFT')
    await expect(api.createVault({ name: 'Kho hai' })).rejects.toMatchObject({ code: 'OWNER_ONE_VAULT' })
  })
  it('gates activation on every asset, accepted beneficiary/executor, and valid policy', async () => {
    const v = await api.createVault({ name: 'Kho' })
    expect((await api.readiness(v.id)).items.every(c => !c.passed)).toBe(true)
    await expect(api.activateVault(v.id, await version())).rejects.toMatchObject({ code: 'OWNER_PREREQUISITES' })
    const a = await api.createAsset(v.id, await assetInput())
    const b = await invite('BENEFICIARY', a.id), e = await invite('EXECUTOR')
    await api.saveLife({ intervalDays: 7, graceDays: 3, version: await version() })
    expect((await api.readiness(v.id)).isReady).toBe(false)
    demo.respond(b.id, b.email, true); demo.respond(e.id, e.email, true)
    expect((await api.readiness(v.id)).isReady).toBe(true)
    await api.activateVault(v.id, await version())
    const second = await api.createAsset(v.id, await assetInput())
    expect(second).toBeTruthy(); expect((await vault()).status).toBe('DRAFT')
    expect((await api.life()).nextDueAt).toBeNull()
  })
  it.each(['EXECUTOR', 'BENEFICIARY'])('rejects self-invitations for %s', async kind => {
    const v = await api.createVault({ name: 'Kho' }), a = await api.createAsset(v.id, await assetInput())
    await expect(invite(kind, kind === 'BENEFICIARY' ? a.id : undefined, ' OWNER@DEMO.TEST ')).rejects.toMatchObject({ code: 'OWNER_SELF_INVITE' })
  })
  it('requires exact recipient email, is single-use, supports decline, revoke, expiry and reinvite', async () => {
    const v = await api.createVault({ name: 'Kho' })
    let i = await invite('EXECUTOR')
    expect(Date.parse(i.expiresAt) - Date.parse(i.createdAt)).toBe(7 * DAY)
    expect(i).not.toHaveProperty('tokenHash')
    expect(() => demo.respond(i.id, 'wrong@demo.test', true)).toThrow(/Email/)
    demo.respond(i.id, i.email, false)
    expect(() => demo.respond(i.id, i.email, true)).toThrow(/kết thúc/)
    i = await invite('EXECUTOR'); await api.revokeInvitation(v.id, i.id, await version())
    expect(() => demo.respond(i.id, i.email, true)).toThrow(/kết thúc/)
    i = await invite('EXECUTOR'); demo.advance(7 * DAY - 1)
    expect((await api.executor(v.id)).current.status).toBe('PENDING')
    demo.advance(1); expect((await api.executor(v.id)).current).toBeNull()
    expect((await api.executor(v.id)).history[0].status).toBe('EXPIRED')
    await expect(invite('EXECUTOR')).resolves.toMatchObject({ status: 'PENDING' })
  })
  it('prevents concurrent current invitations and never assigns random replacements', async () => {
    const v = await api.createVault({ name: 'Kho' })
    const expected = await version()
    const inputs = { kind: 'EXECUTOR', email: 'one@demo.test', version: expected }
    const results = await Promise.allSettled([api.invite(v.id, inputs), api.invite(v.id, inputs)])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const i = (await api.executor(v.id)).current
    await api.revokeInvitation(v.id, i.id, await version())
    expect((await api.executor(v.id)).current).toBeNull()
  })
  it('returns ACTIVE to DRAFT and clears the schedule when accepted assignment is revoked', async () => {
    await loadOwnerScenario(api, demo, 'active')
    const v = await vault(), e = (await api.executor(v.id)).current
    await api.revokeInvitation(v.id, e.id, v.version)
    expect((await vault()).status).toBe('DRAFT'); expect((await api.life()).nextDueAt).toBeNull()
    demo.advance(100 * DAY); expect((await api.cases()).items).toEqual([])
  })
  it.each([{ name: '' }, { name: 'x'.repeat(101) }, { category: 'Inactive' }, { provider: 'x'.repeat(101) }, { handoverInstructions: '' }, { handoverInstructions: 'x'.repeat(2001) }, { maskedIdentifier: '123456789' }])('rejects invalid asset fields %j', async invalid => {
    const v = await api.createVault({ name: 'Kho' })
    await expect(api.createAsset(v.id, { ...await assetInput(), ...invalid })).rejects.toMatchObject({ code: 'OWNER_VALIDATION' })
    expect((await api.assets(v.id)).items).toEqual([])
  })
  it('returns metadata without secrets and never stores Owner data or OTP in localStorage', async () => {
    const v = await api.createVault({ name: 'Kho' }), a = await api.createAsset(v.id, await assetInput())
    expect(JSON.stringify(await api.assets(v.id))).not.toContain('FAKE_ONLY_SECRET')
    expect(a).not.toHaveProperty('secret')
    expect((await api.secret(v.id, a.id)).secret.confidentialContent).toBe('FAKE_ONLY_SECRET')
    expect(JSON.stringify(localStorage)).not.toContain('FAKE_ONLY_SECRET')
  })
  it('does not let submitted asset metadata overwrite identity or workflow state', async () => {
    const v = await api.createVault({ name: 'Kho' }), a = await api.createAsset(v.id, await assetInput())
    const result = await api.updateAsset(v.id, a.id, { ...a, id: 'foreign', vaultId: 'foreign', status: 'CLOSED', version: a.version })
    expect(result).toMatchObject({ id: a.id, vaultId: v.id, status: 'Active' })
  })
  it.each([['png', 'image/png', [137, 80, 78, 71, 13, 10, 26, 10]], ['jpg', 'image/jpeg', [255, 216, 255, 224]]])('accepts valid %s including the exact five-MiB boundary', async (extension, type, signature) => {
    const v = await api.createVault({ name: 'Kho' }), a = await api.createAsset(v.id, await assetInput())
    const bytes = new Uint8Array(5 * 1024 * 1024); bytes.set(signature)
    const d = await api.upload(v.id, a.id, new File([bytes], `demo.${extension}`, { type }), 'Other', { version: await version() })
    expect(d.size).toBe(5 * 1024 * 1024)
  })
  it('does not create duplicate overdue notifications on repeated scheduler reads', async () => {
    await loadOwnerScenario(api, demo, 'case')
    const count = notices.length
    for (let n = 0; n < 10; n++) await api.life()
    expect(notices).toHaveLength(count)
  })
  it('keeps an injected failure visible instead of letting sidebar count requests consume it', async () => {
    await loadOwnerScenario(api, demo, 'active')
    demo.failNext()
    await expect(api.life()).resolves.toHaveProperty('status')
    await expect(api.vaults()).rejects.toMatchObject({ code: 'DEMO_FAILURE' })
    await expect(api.vaults()).resolves.toHaveProperty('items')
  })
  it.each([[7, 3], [60, 30]])('accepts policy boundaries %s/%s and does not schedule DRAFT', async (intervalDays, graceDays) => {
    await api.createVault({ name: 'Kho' })
    await api.saveLife({ intervalDays, graceDays, version: await version() })
    expect((await api.life()).nextDueAt).toBeNull()
  })
  it.each([[6, 3], [61, 3], [7, 2], [7, 31], [7.5, 3]])('rejects policy outside boundaries %s/%s', async (intervalDays, graceDays) => {
    await api.createVault({ name: 'Kho' })
    await expect(api.saveLife({ intervalDays, graceDays, version: await version() })).rejects.toMatchObject({ code: 'OWNER_VALIDATION' })
  })
  it('uses service clock, resets during grace, and creates exactly one snapshot case at grace end', async () => {
    await loadOwnerScenario(api, demo, 'active')
    const life = await api.life(); expect(Date.parse(life.nextDueAt) - Date.parse(life.lastConfirmedAt)).toBe(7 * DAY)
    demo.advance(7 * DAY); expect((await api.life()).status).toBe('GRACE_PERIOD')
    await api.confirmLife(await version()); expect((await api.life()).status).toBe('ACTIVE')
    demo.advance(10 * DAY); expect((await api.life()).status).toBe('VERIFICATION_REQUIRED')
    const cases = (await api.cases()).items; expect(cases).toHaveLength(1)
    expect(cases[0].snapshot.assets[0]).toMatchObject({ status: 'LOCKED' })
    demo.advance(20 * DAY); expect((await api.cases()).items).toHaveLength(1)
    await expect(api.confirmLife(await version())).rejects.toMatchObject({ code: 'OWNER_REPORT_REQUIRED' })
  })
  it('recomputes the status through active, grace and overdue on a policy change', async () => {
    await loadOwnerScenario(api, demo, 'grace')
    const original = await api.life()
    expect(original.status).toBe('GRACE_PERIOD')
    const extended = await api.saveLife({ intervalDays: 14, graceDays: 3, version: original.version })
    expect(extended.status).toBe('ACTIVE')
    expect(Date.parse(extended.nextDueAt)).toBeGreaterThan(Date.parse(demo.now()))
    const shortened = await api.saveLife({ intervalDays: 7, graceDays: 3, version: extended.version })
    expect(shortened.status).toBe('GRACE_PERIOD')
    demo.advance(3 * DAY)
    expect((await api.life()).status).toBe('VERIFICATION_REQUIRED')
  })
  it('locks every edit/delete/revoke/policy operation during an open case', async () => {
    await caseScenario(); const v = await vault(), a = (await api.assets(v.id)).items[0], i = (await api.executor(v.id)).current
    for (const operation of [() => api.updateVault(v.id, { ...v, name: 'Sửa' }), () => api.removeVault(v.id, v.version), () => api.createAsset(v.id, {}), () => api.updateAsset(v.id, a.id, { ...a, name: 'Sửa' }), () => api.removeAsset(v.id, a.id, a.version), () => api.revokeInvitation(v.id, i.id, v.version), () => api.saveLife({ intervalDays: 7, graceDays: 3, version: v.version }), () => api.removeDocument(v.id, a.id, 'missing', v.version)]) await expect(operation()).rejects.toMatchObject({ code: 'OWNER_LOCKED' })
  })
  it('rejects stale writes and duplicate creates without changing saved data', async () => {
    const v = await api.createVault({ name: 'Kho' }), input = await assetInput()
    await api.createAsset(v.id, input)
    await expect(api.createAsset(v.id, input)).rejects.toMatchObject({ code: 'OWNER_STALE' })
    const a = (await api.assets(v.id)).items[0]; demo.stale()
    await expect(api.updateAsset(v.id, a.id, { ...a, name: 'Stale' })).rejects.toMatchObject({ code: 'OWNER_STALE' })
    expect((await api.asset(v.id, a.id)).name).toBe('Tài sản')
  })
  it('validates actual file type, size, signature, download ownership, deletion and errors', async () => {
    const v = await api.createVault({ name: 'Kho' }), a = await api.createAsset(v.id, await assetInput())
    const upload = f => api.upload(v.id, a.id, f, 'Other', { version: (v.version) })
    await expect(upload(new File(['abc'], 'a.txt', { type: 'text/plain' }))).rejects.toMatchObject({ code: 'OWNER_FILE_TYPE' })
    await expect(upload(new File(['bad'], 'a.pdf', { type: 'application/pdf' }))).rejects.toMatchObject({ code: 'OWNER_FILE_TYPE' })
    await expect(upload(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' }))).rejects.toMatchObject({ code: 'OWNER_FILE_SIZE' })
    const file = new File(['%PDF-1.4\nMOCK'], 'fake.pdf', { type: 'application/pdf' })
    const d = await api.upload(v.id, a.id, file, 'Other', { version: await version() })
    expect((await api.documents(v.id, a.id)).items[0]).not.toHaveProperty('blob')
    expect(await (await api.download(v.id, a.id, d.id)).text()).toBe('%PDF-1.4\nMOCK')
    await expect(api.download('foreign', a.id, d.id)).rejects.toMatchObject({ status: 404 })
    await api.removeDocument(v.id, a.id, d.id, await version())
    await expect(api.download(v.id, a.id, d.id)).rejects.toMatchObject({ status: 404 })
  })
  it('creates the asset and every document together, and retries with the current inputs', async () => {
    const v = await api.createVault({ name: 'Kho' }), input = await assetInput()
    const good = new File(['%PDF-1.4'], 'good.pdf', { type: 'application/pdf' })
    const bad = new File(['invalid'], 'bad.pdf', { type: 'application/pdf' })
    await expect(api.createAsset(v.id, input, { files: [good, bad] })).rejects.toMatchObject({ code: 'OWNER_FILE_TYPE' })
    expect((await api.assets(v.id)).items).toEqual([])
    expect(await version()).toBe(input.vaultVersion)
    const updated = await api.createAsset(v.id, { ...input, name: 'Bản sửa' }, { files: [good] })
    expect(updated.name).toBe('Bản sửa')
    expect((await api.documents(v.id, updated.id)).items.map(d => d.name)).toEqual(['good.pdf'])
  })
  it.each(['abort', 'session'])('commits no asset or attachment if %s changes during file validation', async change => {
    const v = await api.createVault({ name: 'Kho' }), input = await assetInput()
    const controller = new AbortController()
    const file = {
      name: 'good.pdf', type: 'application/pdf', size: 8,
      slice: () => ({ arrayBuffer: async () => {
        if (change === 'abort') controller.abort()
        else revision++
        return new TextEncoder().encode('%PDF-1.4').buffer
      } }),
    }
    await expect(api.createAsset(v.id, input, { files: [file], signal: controller.signal })).rejects.toMatchObject(
      change === 'abort' ? { name: 'AbortError' } : { code: 'SESSION_CHANGED' },
    )
    expect((await api.assets(v.id)).items).toEqual([])
  })
  it('requires correct nonexpired OTP, throttles resend, limits attempts and rejects reuse', async () => {
    const c = await caseScenario()
    await expect(api.haltCase(c.id, { otpCode: '123456' })).rejects.toMatchObject({ code: 'OWNER_OTP_EXPIRED' })
    await api.requestHaltOtp({ caseId: c.id })
    await expect(api.requestHaltOtp({ caseId: c.id })).rejects.toMatchObject({ code: 'OWNER_OTP_RATE' })
    for (let n = 0; n < 5; n++) await expect(api.haltCase(c.id, { otpCode: '000000' })).rejects.toMatchObject({ code: 'OWNER_OTP_WRONG' })
    await expect(api.haltCase(c.id, { otpCode: '123456' })).rejects.toMatchObject({ code: 'OWNER_OTP_LOCKED' })
    demo.advance(60000); await api.requestHaltOtp({ caseId: c.id }); demo.advance(300000)
    await expect(api.haltCase(c.id, { otpCode: '123456' })).rejects.toMatchObject({ code: 'OWNER_OTP_EXPIRED' })
    await api.requestHaltOtp({ caseId: c.id }); await api.haltCase(c.id, { otpCode: '123456' })
    await expect(api.haltCase(c.id, { otpCode: '123456' })).rejects.toMatchObject({ code: 'OWNER_ALREADY_ON_HOLD' })
    expect((await vault()).status).toBe('ON_HOLD')
  })
  it('aborts OTP issue and submission before mutating, and freezes only once under concurrent reports', async () => {
    const c = await caseScenario('completed')
    const request = new AbortController()
    const issuing = api.requestHaltOtp({ caseId: c.id, signal: request.signal })
    request.abort()
    await expect(issuing).rejects.toMatchObject({ name: 'AbortError' })
    await api.requestHaltOtp({ caseId: c.id })
    const report = new AbortController()
    const reporting = api.haltCase(c.id, { otpCode: '123456' }, { signal: report.signal })
    report.abort()
    await expect(reporting).rejects.toMatchObject({ name: 'AbortError' })
    expect((await api.caseOptions()).items[0].status).toBe('COMPLETED')
    const results = await Promise.allSettled([1, 2].map(() => api.haltCase(c.id, { otpCode: '123456' })))
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(notices.filter(n => n.title.startsWith('Đã đóng băng'))).toHaveLength(1)
    expect((await api.timeline(c.id)).events.filter(e => e.label === 'OWNER_REPORT_ACTIVE')).toHaveLength(1)
    demo.advance(60000)
    await expect(api.requestHaltOtp({ caseId: c.id })).rejects.toMatchObject({ code: 'OWNER_ALREADY_ON_HOLD' })
  })
  it.each(['case', 'approved', 'rejected'])('only restores %s after verification and no release', async scenario => {
    const c = await caseScenario(scenario)
    await api.requestHaltOtp({ caseId: c.id }); await api.haltCase(c.id, { otpCode: '123456' })
    demo.verifyOwner(c.id, false); expect((await vault()).status).toBe('ON_HOLD')
    demo.verifyOwner(c.id, true); expect((await api.caseOptions()).items[0].status).toBe('CANCELLED'); expect((await vault()).status).toBe('ACTIVE')
    expect((await api.life()).lastConfirmedAt).toBe(demo.now())
  })
  it.each(['released', 'completed'])('freezes %s and retains ON_HOLD after verification when data was released', async scenario => {
    const c = await caseScenario(scenario)
    await api.requestHaltOtp({ caseId: c.id }); await api.haltCase(c.id, { otpCode: '123456' })
    demo.verifyOwner(c.id, true)
    expect((await vault()).status).toBe('ON_HOLD'); expect((await api.caseOptions()).items[0].status).toBe('ON_HOLD')
  })
  it('isolates vaults and denies locked/foreign access', async () => {
    const v = await api.createVault({ name: 'Kho' })
    user = { ...user, id: 52 }; expect((await api.vaults()).items).toHaveLength(0)
    await expect(api.vault(v.id)).rejects.toMatchObject({ status: 404 })
    user.status = 'LOCKED'; await expect(api.assetTypes()).rejects.toMatchObject({ status: 403 })
    expect(normalizeRole('USER')).toBe('Owner'); expect(sortRoles(['USER'])).toEqual(['Owner'])
  })
})
