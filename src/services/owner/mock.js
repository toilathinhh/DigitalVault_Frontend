import { fail } from './contract'
import { secretError } from '../../utils/owner/secret'
import { validateAssetMetadata } from '../../utils/owner/assetFields'

const DAY = 86400000
const copy = value => structuredClone(value)
const current = row => ['PENDING', 'ACCEPTED'].includes(row.status)
export function createMockOwnerService({ getIdentity, getSessionRevision = () => null, onNotification, initialTime = Date.now() }) {
  const stores = new Map()
  const listeners = new Set()
  let time = initialTime
  const now = () => new Date(time).toISOString()
  const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2, '0')).join('')
  const emit = () => listeners.forEach(fn => fn())
  function actor() {
    const user = getIdentity()
    if (!user?.id) fail('UNAUTHENTICATED', 'Vui lòng đăng nhập lại.', 401)
    if (!['ACTIVE', 'Active'].includes(user.status) || !user.emailVerified) fail('FORBIDDEN', 'Tài khoản chưa hoạt động hoặc chưa xác minh email.', 403)
    if (!user.roles?.some(r => ['USER', 'User', 'Owner'].includes(r))) fail('FORBIDDEN', 'Tài khoản không có quan hệ Owner.', 403)
    return user
  }
  function state() {
    const user = actor(), key = String(user.id)
    if (!stores.has(key)) stores.set(key, { vault: null, assets: [], invitations: [], documents: [], cases: [], events: [], otp: null, failure: null })
    const s = stores.get(key)
    tick(s)
    return s
  }
  function guardRequest(signal) {
    const { id } = actor()
    const revision = getSessionRevision()
    const check = () => {
      signal?.throwIfAborted()
      if (revision !== getSessionRevision() || id !== actor().id) {
        fail('SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.', 401)
      }
    }
    check()
    return check
  }
  const types = [
    { id: 'BankAccount', name: 'Tài khoản ngân hàng', active: true }, { id: 'Cryptocurrency', name: 'Ví tài sản số', active: true },
    { id: 'EmailAccount', name: 'Tài khoản email', active: true }, { id: 'SocialMedia', name: 'Tài khoản mạng xã hội', active: true },
    { id: 'CloudStorage', name: 'Lưu trữ đám mây', active: true }, { id: 'Credential', name: 'Thông tin truy cập', active: true },
    { id: 'Document', name: 'Tài liệu số', active: true }, { id: 'Other', name: 'Tài sản khác', active: true },
    { id: 'Inactive', name: 'Loại đã ngừng sử dụng', active: false },
  ]
  function event(s, action, resourceName = s.vault?.name || 'Kho', outcome = 'Success', caseId) {
    const e = { id: crypto.randomUUID(), action, actionCode: action, label: action, resourceName, outcome, occurredAt: now(), actorName: actor().fullName, caseId }
    s.events.unshift(e)
  }
  function notify(title, message = 'Có cập nhật trong kế hoạch di sản. Vui lòng kiểm tra trong không gian Owner.') {
    onNotification?.(actor().id, { title, message, createdAt: now() })
  }
  const openCase = s => s.cases.some(c => !['CANCELLED', 'COMPLETED'].includes(c.status))
  function vault(s, id) { if (!s.vault || String(id) !== s.vault.id) fail('NOT_FOUND', 'Không tìm thấy kho thuộc tài khoản của bạn.', 404); return s.vault }
  function asset(s, v, id) { vault(s, v); const a = s.assets.find(a => a.id === String(id)); if (!a) fail('NOT_FOUND', 'Không tìm thấy tài sản thuộc kho.', 404); return a }
  function editable(s, v) { const row = vault(s, v); if (!['DRAFT', 'ACTIVE'].includes(row.status) || openCase(s)) fail('OWNER_LOCKED', 'Kho bị khóa: chỉ sửa khi DRAFT/ACTIVE và chưa có hồ sơ mở.', 409); return row }
  function version(row, expected) { if (expected !== row.version) fail('OWNER_STALE', 'Dữ liệu đã thay đổi. Tải lại trước khi thử lại; bản nhập chưa được lưu.', 409) }
  function touch(s) { if (s.vault) { s.vault.version = crypto.randomUUID(); s.vault.updatedAt = now() } }
  function checks(s) {
    return [
      { code: 'HAS_ASSETS', message: 'Có ít nhất một tài sản', passed: s.assets.length > 0 },
      { code: 'BENEFICIARIES_ACCEPTED', message: 'Mỗi tài sản có người thụ hưởng đã chấp nhận', passed: s.assets.length > 0 && s.assets.every(a => s.invitations.some(i => i.assetId === a.id && i.status === 'ACCEPTED')) },
      { code: 'HAS_EXECUTOR', message: 'Người thi hành đã chấp nhận', passed: s.invitations.some(i => i.kind === 'EXECUTOR' && i.status === 'ACCEPTED') },
      { code: 'VALID_POLICY', message: 'Chu kỳ 7–60 ngày; ân hạn 3–30 ngày', passed: validPolicy(s.vault?.policy) },
    ]
  }
  function validPolicy(p) { return p && Number.isInteger(p.intervalDays) && p.intervalDays >= 7 && p.intervalDays <= 60 && Number.isInteger(p.graceDays) && p.graceDays >= 3 && p.graceDays <= 30 }
  function schedule(s) {
    const p = s.vault.policy
    p.lastConfirmedAt = now(); p.nextDueAt = new Date(time + p.intervalDays * DAY).toISOString(); p.graceEndsAt = new Date(time + (p.intervalDays + p.graceDays) * DAY).toISOString(); p.status = 'ACTIVE'
  }
  function stop(s) { if (s.vault?.policy) { s.vault.policy.nextDueAt = null; s.vault.policy.graceEndsAt = null; s.vault.policy.status = 'PAUSED' } }
  function reconcile(s) { if (s.vault?.status === 'ACTIVE' && !checks(s).every(c => c.passed)) { s.vault.status = 'DRAFT'; stop(s); notify('Kho trở về bản nháp: cần hoàn thiện điều kiện kích hoạt') } }
  function tick(s) {
    let changed = false
    for (const i of s.invitations) if (i.status === 'PENDING' && time >= Date.parse(i.expiresAt)) { i.status = 'EXPIRED'; i.tokenHash = null; changed = true; notify('Lời mời đã hết hạn') }
    reconcile(s)
    const p = s.vault?.policy
    if (s.vault?.status === 'ACTIVE' && p?.nextDueAt) {
      if (time >= Date.parse(p.graceEndsAt) && !openCase(s)) {
        p.status = 'VERIFICATION_REQUIRED'; s.vault.status = 'ON_HOLD'
        const c = { id: crypto.randomUUID(), vaultId: s.vault.id, vaultName: s.vault.name, status: 'WAITING_FOR_EVIDENCE', createdAt: now(), snapshot: { executorId: s.invitations.find(i => i.kind === 'EXECUTOR' && i.status === 'ACCEPTED').id, assets: s.assets.map(a => ({ assetId: a.id, beneficiaryId: s.invitations.find(i => i.assetId === a.id && i.status === 'ACCEPTED').id, status: 'LOCKED' })) } }
        s.cases.unshift(c); event(s, 'WAITING_FOR_EVIDENCE', c.id, 'Success', c.id); notify('Hết ân hạn: đã tạo hồ sơ chờ chứng cứ'); changed = true
      } else {
        const nextStatus = time < Date.parse(p.nextDueAt) ? 'ACTIVE' : 'GRACE_PERIOD'
        if (p.status !== nextStatus) {
          p.status = nextStatus
          changed = true
          if (nextStatus === 'GRACE_PERIOD') notify('Đến hạn check-in: đang trong thời gian ân hạn')
        }
      }
    }
    if (changed) touch(s)
  }
  const paged = (items, p = {}) => ({ items: copy(items.slice(((p.page || 1) - 1) * (p.pageSize || 20), (p.page || 1) * (p.pageSize || 20))), totalCount: items.length })
  function view(s, a) { const { secret: _secret, ...row } = a; const i = s.invitations.find(i => i.assetId === a.id && current(i)); return { ...copy(row), beneficiaryEmail: i?.email || null, beneficiaryStatus: i?.status || null, hasSecret: Object.keys(a.secret || {}).length > 0 } }
  function safeInvite(i) { const { tokenHash: _hash, ...row } = i; return copy(row) }
  function finish(s, action) { reconcile(s); touch(s); event(s, action); emit() }
  function validateAsset(input) {
    const invalidSecret = secretError(input.secret)
    if (invalidSecret) fail('OWNER_VALIDATION', invalidSecret)
    const [firstError] = Object.values(validateAssetMetadata(input))
    if (firstError) fail('OWNER_VALIDATION', firstError)
    if (!types.some(t => t.id === input.category && t.active)) fail('OWNER_VALIDATION', 'Chọn loại tài sản đang hoạt động.')
  }
  const assetData = input => Object.fromEntries(Object.entries(input).filter(([key]) => ['name', 'category', 'description', 'provider', 'maskedIdentifier', 'handoverInstructions', 'secret'].includes(key)))
  async function validateAttachment(file) {
    const ext = file?.name?.split('.').pop()?.toLowerCase(), allowed = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' }
    if (!allowed[ext] || file.type !== allowed[ext]) fail('OWNER_FILE_TYPE', 'Chỉ chấp nhận PDF/JPG/PNG với loại nội dung phù hợp.')
    if (!file.size || file.size > 5 * 1024 * 1024) fail('OWNER_FILE_SIZE', 'Tài liệu phải có nội dung và không vượt quá 5 MB.', 413)
    const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    const matches = ext === 'pdf' ? [37, 80, 68, 70, 45].every((b, i) => bytes[i] === b) : ext === 'png' ? [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b) : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    if (!matches) fail('OWNER_FILE_TYPE', 'Nội dung tệp không khớp PDF/JPG/PNG.')
  }
  function documentRecord(assetId, file, documentType) {
    return { id: crypto.randomUUID(), assetId, name: file.name, size: file.size, contentType: file.type, documentType, createdAt: now(), blob: file }
  }
  function reportableCase(s, id) {
    const record = s.cases.find(c => c.id === id)
    if (!record || record.status === 'CANCELLED') fail('NOT_FOUND', 'Hồ sơ không còn cho phép báo hoạt động.', 404)
    if (record.status === 'ON_HOLD') fail('OWNER_ALREADY_ON_HOLD', 'Hồ sơ đã được đóng băng.', 409)
    return record
  }
  const api = {
    dashboard: () => { const s = state(), accepted = s.invitations.filter(i => i.kind === 'BENEFICIARY' && i.status === 'ACCEPTED').length; return { vaultCount: s.vault ? 1 : 0, assetCount: s.assets.length, beneficiaryCount: new Set(s.invitations.filter(i => i.kind === 'BENEFICIARY' && i.status === 'ACCEPTED').map(i => i.email)).size, openHandoverCases: s.cases.filter(c => !['CANCELLED', 'COMPLETED'].includes(c.status)).length, allocation: { fully: accepted, partially: s.invitations.filter(i => i.kind === 'BENEFICIARY' && i.status === 'PENDING').length, unallocated: s.assets.length - accepted }, executor: { acceptedEmail: s.invitations.find(i => i.kind === "EXECUTOR" && i.status === "ACCEPTED")?.email || null, vaultsWithExecutor: s.invitations.some(i => i.kind === 'EXECUTOR' && i.status === 'ACCEPTED') ? 1 : 0, vaultsWithoutExecutor: s.vault && !s.invitations.some(i => i.kind === 'EXECUTOR' && i.status === 'ACCEPTED') ? 1 : 0 }, proofOfLife: api.life() } },
    assetTypes: () => copy(types),
    vaults: p => { const s = state(); return paged(s.vault ? [s.vault] : [], p) },
    vault: v => { const s = state(); return { ...copy(vault(s, v)), hasOpenCase: openCase(s) } },
    createVault: input => { const s = state(); if (s.vault) fail('OWNER_ONE_VAULT', 'Mỗi người dùng chỉ có một kho.', 409); if (!input.name?.trim() || input.name.trim().length > 100) fail('OWNER_VALIDATION', 'Tên kho bắt buộc, tối đa 100 ký tự.'); s.vault = { id: String(actor().id), name: input.name.trim(), description: input.description || '', status: 'DRAFT', version: crypto.randomUUID(), handoverInstructions: '', updatedAt: now(), policy: null }; finish(s, 'CREATE_VAULT'); return copy(s.vault) },
    updateVault: (v, input) => { const s = state(), row = editable(s, v); version(row, input.version); if (!input.name?.trim() || input.name.length > 100) fail('OWNER_VALIDATION', 'Tên kho bắt buộc, tối đa 100 ký tự.'); row.name = input.name.trim(); row.description = input.description || ''; finish(s, 'UPDATE_VAULT'); return copy(row) },
    removeVault: (v, expected) => { const s = state(), row = editable(s, v); version(row, expected); s.vault = null; s.assets = []; s.invitations = []; s.documents = []; s.cases = []; s.otp = null; event(s, 'REMOVE_VAULT'); emit() },
    readiness: v => { const s = state(); vault(s, v); const items = checks(s); return { isReady: items.every(c => c.passed), items } },
    activateVault: (v, expected) => { const s = state(), row = editable(s, v); version(row, expected); if (row.status !== 'DRAFT' || !checks(s).every(c => c.passed)) fail('OWNER_PREREQUISITES', 'Chưa đủ điều kiện kích hoạt. Kiểm tra tài sản, lời mời đã chấp nhận và chính sách.'); row.status = 'ACTIVE'; schedule(s); finish(s, 'ACTIVATE'); return copy(row) },
    assets: (v, p = {}) => { const s = state(); vault(s, v); return paged(s.assets.filter(a => (!p.category || a.category === p.category) && a.name.toLocaleLowerCase('vi').includes((p.search || '').toLocaleLowerCase('vi'))).map(a => view(s, a)), p) },
    assetOptions: v => { const s = state(); vault(s, v); return { items: s.assets.map(a => view(s, a)), totalCount: s.assets.length } },
    asset: (v, id) => { const s = state(); return view(s, asset(s, v, id)) },
    createAsset: async (v, input, { files = [], signal } = {}) => {
      const check = guardRequest(signal)
      version(editable(state(), v), input.vaultVersion)
      validateAsset(input)
      for (const file of files) {
        await validateAttachment(file)
        check()
      }
      const s = state(), row = editable(s, v)
      version(row, input.vaultVersion)
      const a = {
        description: '', provider: '', maskedIdentifier: '', ...copy(assetData(input)),
        id: crypto.randomUUID(), vaultId: v, name: input.name.trim(), status: 'Active',
        version: crypto.randomUUID(), updatedAt: now(), secret: copy(input.secret || {}),
      }
      const documents = files.map(file => documentRecord(a.id, file, 'Other'))
      s.assets.push(a)
      s.documents.push(...documents)
      finish(s, 'CREATE_ASSET')
      return view(s, a)
    },
    updateAsset: (v, id, input) => { const s = state(); editable(s, v); const a = asset(s, v, id); version(a, input.version); const next = { ...a, ...copy(assetData(input)) }; validateAsset(next); Object.assign(a, next, { version: crypto.randomUUID(), updatedAt: now() }); finish(s, 'UPDATE_ASSET'); return view(s, a) },
    removeAsset: (v, id, expected) => { const s = state(); editable(s, v); const a = asset(s, v, id); version(a, expected); s.assets = s.assets.filter(a => a.id !== id); s.documents = s.documents.filter(d => d.assetId !== id); s.invitations.filter(i => i.assetId === id && current(i)).forEach(i => { i.status = 'REVOKED'; i.tokenHash = null }); finish(s, 'REMOVE_ASSET') },
    secret: (v, id, signal) => { signal?.throwIfAborted(); const s = state(), a = asset(s, v, id); event(s, 'READ_SECRET', a.name); return { secret: copy(a.secret) } },
    saveAssetInstructions: (v, id, input) => api.updateAsset(v, id, { handoverInstructions: input.instructions, version: input.version }),
    saveVaultInstructions: (v, input) => { const s = state(), row = editable(s, v); version(row, input.version); if (input.instructions.length > 2000) fail('OWNER_VALIDATION', 'Hướng dẫn tối đa 2.000 ký tự.'); row.handoverInstructions = input.instructions; finish(s, 'UPDATE_INSTRUCTIONS'); return copy(row) },
    invitations: v => { const s = state(); vault(s, v); return { items: s.invitations.map(safeInvite) } },
    executor: v => { const s = state(); vault(s, v); const rows = s.invitations.filter(i => i.kind === 'EXECUTOR'); return { current: rows.find(current) ? safeInvite(rows.find(current)) : null, history: rows.filter(i => !current(i)).map(safeInvite) } },
    invite: async (v, input) => {
      // Generate a cryptographically random token; retain only its hash, never browser storage.
      const token = crypto.getRandomValues(new Uint8Array(32)); const digest = await crypto.subtle.digest('SHA-256', token)
      const s = state(), row = editable(s, v); version(row, input.version)
      const email = String(input.email || '').trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('OWNER_VALIDATION', 'Nhập email hợp lệ.')
      if (email === actor().email.trim().toLowerCase()) fail('OWNER_SELF_INVITE', 'Không thể tự mời chính mình.')
      if (!['EXECUTOR', 'BENEFICIARY'].includes(input.kind)) fail('OWNER_VALIDATION', 'Loại lời mời không hợp lệ.')
      if (input.kind === 'BENEFICIARY') asset(s, v, input.assetId)
      const scope = input.kind === 'EXECUTOR' ? null : input.assetId
      if (s.invitations.some(i => i.kind === input.kind && i.assetId === scope && current(i))) fail('OWNER_INVITATION_EXISTS', 'Đã có lời mời hiện hành. Thu hồi trước khi mời lại.', 409)
      const i = { id: crypto.randomUUID(), kind: input.kind, assetId: scope, email, status: 'PENDING', createdAt: now(), expiresAt: new Date(time + 7 * DAY).toISOString(), tokenHash: Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') }
      s.invitations.unshift(i); notify('Đã tạo lời mời (mô phỏng, không gửi email)'); finish(s, 'INVITE'); return safeInvite(i)
    },
    revokeInvitation: (v, id, expected) => { const s = state(), row = editable(s, v); version(row, expected); const i = s.invitations.find(i => i.id === id); if (!i || !current(i)) fail('OWNER_INVITATION_ENDED', 'Lời mời đã kết thúc.', 409); i.status = 'REVOKED'; i.tokenHash = null; finish(s, 'REVOKE_INVITATION') },
    life: () => { const s = state(); return { intervalDays: 30, graceDays: 7, lastConfirmedAt: null, nextDueAt: null, graceEndsAt: null, status: 'PAUSED', ...copy(s.vault?.policy || {}), version: s.vault?.version, editable: Boolean(s.vault && ['DRAFT', 'ACTIVE'].includes(s.vault.status) && !openCase(s)), canCheckIn: s.vault?.status === 'ACTIVE' && !openCase(s) } },
    saveLife: input => { const s = state(), row = editable(s, s.vault?.id); version(row, input.version); if (!validPolicy(input)) fail('OWNER_VALIDATION', 'Chu kỳ phải từ 7–60 ngày; ân hạn từ 3–30 ngày.'); row.policy = { lastConfirmedAt: null, nextDueAt: null, graceEndsAt: null, status: "PAUSED", ...row.policy, intervalDays: input.intervalDays, graceDays: input.graceDays }; if (row.status === 'ACTIVE') { const last = Date.parse(row.policy.lastConfirmedAt); row.policy.nextDueAt = new Date(last + input.intervalDays * DAY).toISOString(); row.policy.graceEndsAt = new Date(last + (input.intervalDays + input.graceDays) * DAY).toISOString() }; tick(s); finish(s, 'SAVE_POLICY'); return api.life() },
    confirmLife: expected => { const s = state(), row = vault(s, s.vault?.id); version(row, expected); if (row.status !== 'ACTIVE' || openCase(s) || !validPolicy(row.policy)) fail('OWNER_REPORT_REQUIRED', 'Không thể check-in. Kích hoạt kho hoặc dùng Báo còn hoạt động khi có hồ sơ.', 409); schedule(s); finish(s, 'CHECK_IN'); return api.life() },
    documents: (v, id) => { const s = state(); asset(s, v, id); return { items: s.documents.filter(d => d.assetId === id).map(({ blob: _blob, ...d }) => copy(d)) } },
    upload: async (v, id, file, documentType, options = {}) => {
      const check = guardRequest(options.signal)
      await validateAttachment(file)
      check()
      const s = state(); editable(s, v); asset(s, v, id); version(s.vault, options.version)
      const d = documentRecord(id, file, documentType)
      s.documents.push(d); options.onUploadProgress?.({ loaded: file.size, total: file.size }); finish(s, 'UPLOAD_DOCUMENT'); const { blob: _blob, ...metadata } = d; return copy(metadata)
    },
    download: (v, a, id) => { const s = state(); asset(s, v, a); const d = s.documents.find(d => d.id === id && d.assetId === a); if (!d) fail('NOT_FOUND', 'Tài liệu không còn tồn tại.', 404); event(s, 'DOWNLOAD', d.name); return d.blob },
    removeDocument: (v, a, id, expected) => { const s = state(); editable(s, v); asset(s, v, a); version(s.vault, expected); if (!s.documents.some(d => d.id === id && d.assetId === a)) fail('NOT_FOUND', 'Tài liệu không còn tồn tại.', 404); s.documents = s.documents.filter(d => d.id !== id); finish(s, 'DELETE_DOCUMENT') },
    cases: p => paged(state().cases, p), caseOptions: () => ({ items: copy(state().cases) }),
    timeline: id => { const s = state(); if (!s.cases.some(c => c.id === id)) fail('NOT_FOUND', 'Hồ sơ không thuộc tài khoản.', 404); return { events: copy(s.events.filter(e => e.caseId === id)) } },
    requestHaltOtp: async ({ caseId, signal }) => {
      const check = guardRequest(signal)
      const otpHash = await hash('123456')
      check()
      const s = state()
      reportableCase(s, caseId)
      if (s.otp && time < s.otp.resendAt) fail('OWNER_OTP_RATE', 'Chờ 60 giây trước khi gửi lại OTP.', 429)
      s.otp = { otpHash, caseId, expiresAt: time + 300000, resendAt: time + 60000, attempts: 0 }
      return { expiresAt: new Date(s.otp.expiresAt).toISOString(), resendAt: new Date(s.otp.resendAt).toISOString() }
    },
    haltCase: async (id, input, { signal } = {}) => {
      const check = guardRequest(signal)
      const inputHash = await hash(String(input.otpCode))
      check()
      const s = state(), c = reportableCase(s, id), otp = s.otp
      if (!otp || otp.caseId !== id || time >= otp.expiresAt) fail('OWNER_OTP_EXPIRED', 'OTP hết hạn, đã dùng hoặc chưa được yêu cầu.')
      if (otp.attempts >= 5) fail('OWNER_OTP_LOCKED', 'Đã dùng hết 5 lần thử. Yêu cầu mã mới.', 429)
      otp.attempts++
      if (inputHash !== otp.otpHash) fail('OWNER_OTP_WRONG', 'OTP không đúng. Tối đa 5 lần thử.')
      otp.otpHash = null
      c.status = 'ON_HOLD'
      c.reportedAt = now()
      c.accessSessionExpiresAt = new Date(time + 600000).toISOString()
      s.vault.status = 'ON_HOLD'
      stop(s)
      notify('Đã đóng băng hồ sơ; đang chờ xác minh Owner')
      event(s, 'OWNER_REPORT_ACTIVE', id, 'Success', id)
      touch(s)
      emit()
      return { caseId: id, haltedAt: now(), status: 'ON_HOLD' }
    },
    activity: p => paged(state().events, p),
    accessLog: (v, p = {}) => {
      const s = state()
      vault(s, v)
      return paged(s.events.filter(e => {
        const time = Date.parse(e.occurredAt)
        return ['DOWNLOAD', 'READ_SECRET', 'OTP_DENIED', 'ACCESS_DENIED'].includes(e.action)
          && (!p.from || time >= Date.parse(p.from)) && (!p.to || time <= Date.parse(p.to))
      }), p)
    },
  }
  const demo = {
    now, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) },
    advance: milliseconds => { if (!Number.isFinite(milliseconds) || milliseconds < 0) fail('OWNER_VALIDATION', 'Chỉ tiến thời gian mô phỏng về phía trước.'); time += milliseconds; state(); emit() },
    respond: (id, email, accepted) => { const s = state(), i = s.invitations.find(i => i.id === id); if (!i || i.status !== 'PENDING' || !i.tokenHash) fail('OWNER_INVITATION_ENDED', 'Lời mời đã kết thúc hoặc đã dùng.', 409); if (i.email !== email.trim().toLowerCase()) fail('FORBIDDEN', 'Email đăng nhập phải trùng email được mời.', 403); i.status = accepted ? 'ACCEPTED' : 'DECLINED'; i.tokenHash = null; i.respondedAt = now(); notify(accepted ? 'Người nhận đã chấp nhận lời mời' : 'Người nhận đã từ chối lời mời'); finish(s, accepted ? 'ACCEPT_INVITATION' : 'DECLINE_INVITATION') },
    verifyOwner: (id, verified) => { const s = state(), c = s.cases.find(c => c.id === id); if (!c || c.status !== 'ON_HOLD') fail('OWNER_CASE_STATE', 'Chỉ xác minh hồ sơ ON_HOLD.', 409); if (verified && !c.snapshot.assets.some(a => ['RELEASED', 'RECEIVED'].includes(a.status))) { if (!checks(s).every(c => c.passed)) fail('OWNER_PREREQUISITES', 'Cần hoàn thiện điều kiện trước khi khôi phục.'); c.status = 'CANCELLED'; s.vault.status = 'ACTIVE'; schedule(s) }; event(s, c.status === 'CANCELLED' ? 'OWNER_VERIFIED_CANCELLED' : 'MANUAL_REVIEW_REQUIRED', id, 'Success', id); notify(c.status === 'CANCELLED' ? 'Đã xác minh Owner và khôi phục lịch' : 'Giữ ON_HOLD để xử lý thủ công'); touch(s); emit() },
    caseTransition: (id, status) => { const s = state(), c = s.cases.find(c => c.id === id); const allowed = { WAITING_FOR_EVIDENCE: ['UNDER_REVIEW'], MORE_EVIDENCE_REQUIRED: ['UNDER_REVIEW'], UNDER_REVIEW: ['APPROVED', 'REJECTED', 'MORE_EVIDENCE_REQUIRED'], APPROVED: ['IN_HANDOVER'], IN_HANDOVER: ['COMPLETED'] }; if (!c || !allowed[c.status]?.includes(status)) fail('OWNER_CASE_STATE', 'Chuyển trạng thái mô phỏng không hợp lệ.', 409); c.status = status; if (status === 'IN_HANDOVER') c.snapshot.assets.forEach(a => { a.status = 'RELEASED' }); if (status === 'COMPLETED') { c.snapshot.assets.forEach(a => { a.status = 'RECEIVED' }); s.vault.status = 'CLOSED' }; event(s, status, id, 'Success', id); touch(s); emit() },
    failNext: () => { state().failure = 'Lỗi dịch vụ mô phỏng. Thử tải lại.'; emit() },
    stale: () => { const s = state(); s.assets.forEach(a => { a.version = crypto.randomUUID() }); touch(s); emit() },
    reset: () => { stores.delete(String(actor().id)); emit() },
  }
  // Promise contract shared by both adapters, including synchronous validation errors.
  const service = Object.fromEntries(Object.entries(api).map(([name, fn]) => [name, async (...args) => {
    try {
      const user = actor(), s = stores.get(String(user.id))
      // Target the mounted workspace resource. Sidebar unread-count reads must
      // not consume the demo error and silently hide it from the user.
      if (name === 'vaults' && s?.failure) { const message = s.failure; s.failure = null; fail('DEMO_FAILURE', message, 503) }
      return await fn(...args)
    }
    catch (error) {
      if (error.name === 'AbortError' || error.code === 'SESSION_CHANGED') throw error
      // Minimal audit metadata only: never retain arguments, content or OTP.
      const user = getIdentity(), s = user?.id && stores.get(String(user.id))
      if (s) s.events.unshift({ id: crypto.randomUUID(), action: 'ACCESS_DENIED', actionCode: name, resourceName: 'Owner', outcome: 'Failure', occurredAt: now(), actorName: user.fullName })
      throw error
    }
  }]))
  return { service, demo }
}
