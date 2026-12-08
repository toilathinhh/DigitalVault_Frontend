import { http, HttpResponse } from 'msw'
import { db, DEMO_OTP } from '../db'
import { userFromRequest } from '../helpers'
import { ownerDb } from '../ownerDb'
import { canEditVault, CATEGORY_LABELS, parsePercentage, validateDocument, validateLifeSettings } from '../../utils/owner/rules'

class MockFault extends Error { constructor(status, message, code = '') { super(message); this.status = status; this.code = code } }
const fail = (status, message, code) => { throw new MockFault(status, message, code) }
const iso = () => new Date().toISOString()
const updated = (record) => { record.version = crypto.randomUUID(); record.updatedAt = iso(); return record }
function page(items, url) {
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize')) || 20))
  const current = Math.max(1, Number(url.searchParams.get('page')) || 1)
  return { items: items.slice((current - 1) * pageSize, current * pageSize), totalCount: items.length, page: current, pageSize }
}
function actor(request, requireOwner = true) {
  const user = userFromRequest(request)
  if (!user || user.status !== 'Active') fail(401, 'Phiên đăng nhập không hợp lệ.')
  if (requireOwner && !user.roles.includes('Owner')) fail(403, 'Tài khoản không có quyền Owner.')
  return user
}
function vaultFor(id, user) {
  return ownerDb().vaults.find(v => v.id === id && v.ownerId === user.id && v.status !== 'Removed') || fail(404, 'Không tìm thấy kho.')
}
function assetFor(vaultId, id) {
  return ownerDb().assets.find(a => a.id === id && a.vaultId === vaultId && a.status !== 'Removed') || fail(404, 'Không tìm thấy tài sản.')
}
function editable(vault) { if (!canEditVault(vault.status)) fail(409, 'Kho đang ở trạng thái không cho phép chỉnh sửa.') }
function editableAsset(asset) { if (asset.status !== 'Active') fail(409, 'Trạng thái tài sản chưa cho phép chỉnh sửa.') }
function version(record, input) { if (input.version !== record.version) fail(409, 'Dữ liệu đã thay đổi. Tải lại trước khi lưu.') }
function name(input) { if (!String(input.name || '').trim() || input.name.length > 120) fail(400, 'Tên bắt buộc, tối đa 120 ký tự trong mock profile.') }
const safeVault = ({ ownerId: _owner, ...vault }) => ({ ...vault, handoverInstructions: vault.handoverInstructions ?? null })
const vaultSummary = vault => { const { handoverInstructions: _instructions, ...summary } = safeVault(vault); return summary }
const assetSummary = ({ handoverInstructions: _instructions, ...summary }) => summary
function saveInstructions(record, input) {
  version(record, input)
  if (input.instructions != null && (typeof input.instructions !== 'string' || input.instructions.length > 4000)) fail(400, 'Hướng dẫn tối đa 4000 ký tự.')
  record.handoverInstructions = input.instructions?.trim() ? input.instructions : null
  return updated(record)
}
const pointsFor = (assetId) => ownerDb().allocations.filter(a => a.assetId === assetId && a.status === 'Active').reduce((sum, a) => sum + a.points, 0)
function readiness(vault) {
  const assets = ownerDb().assets.filter(a => a.vaultId === vault.id && a.status === 'Active')
  const checks = [
    { label: 'Có ít nhất một tài sản Active', passed: assets.length > 0 },
    { label: 'Mỗi tài sản Active được phân bổ đủ 100%', passed: assets.length > 0 && assets.every(a => pointsFor(a.id) === 10000) },
    { label: 'Người được phân bổ đang Active', passed: ownerDb().allocations.filter(a => a.vaultId === vault.id && a.status === 'Active').every(a => db().users.some(u => u.id === a.userId && u.status === 'Active')) },
  ]
  return { ready: checks.every(c => c.passed), checks }
}
const eligible = (vault) => [
  { userId: 2, fullName: 'Trần Thi Hành', organization: 'Tổ chức thi hành mẫu' },
  { userId: 202, fullName: 'Nguyễn Thiện', organization: 'Ứng viên thay thế mẫu' },
].filter(u => u.userId !== vault.ownerId
  && !ownerDb().allocations.some(a => a.vaultId === vault.id && a.userId === u.userId && a.status === 'Active')
  && !ownerDb().executors[vault.id]?.history.some(a => a.userId === u.userId && ['Declined', 'Revoked', 'Replaced'].includes(a.status)))
function assign(vault, candidate, method) {
  const record = ownerDb().executors[vault.id] || { current: null, history: [] }
  if (record.current) record.history.push({ ...record.current, status: 'Revoked' })
  record.current = { id: crypto.randomUUID(), ...candidate, status: 'Pending', method, assignedAt: iso() }
  ownerDb().executors[vault.id] = record
  return record
}
function withAllocationDto(row) {
  return {
    ...row,
    allocationId: row.id,
    beneficiaryId: row.userId,
    beneficiaryName: row.fullName,
    beneficiaryEmail: row.email,
    createdAt: row.createdAt || row.updatedAt || iso(),
  }
}
function allocation(vault, assetIds, input, user) {
  const email = String(input.email || '').trim().toLowerCase()
  const beneficiary = db().users.find(u => u.email.toLowerCase() === email && u.status === 'Active')
  const points = parsePercentage(input.percentage)
  if (!beneficiary) fail(422, 'Email này chưa có tài khoản hoạt động hoặc không đủ điều kiện làm người thụ hưởng.', 'BENEFICIARY_NOT_ELIGIBLE')
  if (beneficiary.id === user.id) fail(422, 'Bạn không thể tự chỉ định chính mình làm người thụ hưởng.', 'CANNOT_ALLOCATE_TO_SELF')
  if (ownerDb().executors[vault.id]?.current?.userId === beneficiary.id) fail(422, 'Người thi hành hiện tại không thể đồng thời là người thụ hưởng của kho.')
  if (!points || !assetIds.length) fail(422, 'Tỷ lệ hoặc danh sách tài sản không hợp lệ.')
  if (assetIds.some(assetId => ownerDb().allocations.some(a => a.assetId === assetId && a.userId === beneficiary.id && a.status === 'Active'))) {
    fail(409, 'Người thụ hưởng này đã được phân bổ cho tài sản này rồi.', 'DUPLICATE_BENEFICIARY')
  }
  if (assetIds.some(id => pointsFor(id) + points > 10000)) {
    fail(409, 'Tổng tỷ lệ phân bổ cho tài sản này không được vượt quá 100%.', 'ALLOCATION_EXCEEDS_100')
  }
  const now = iso()
  if (!beneficiary.roles.includes('Beneficiary')) beneficiary.roles.push('Beneficiary')
  const rows = assetIds.map(assetId => ({
    id: crypto.randomUUID(),
    vaultId: vault.id,
    assetId,
    userId: beneficiary.id,
    fullName: beneficiary.fullName,
    email,
    points,
    percentage: points / 100,
    status: 'Active',
    version: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  }))
  ownerDb().allocations.push(...rows)
  return rows.map(withAllocationDto)
}
function lifeFor(user) {
  if (!ownerDb().life[user.id]) {
    const last = new Date(); last.setDate(last.getDate() - 5)
    ownerDb().life[user.id] = { intervalDays: 90, graceDays: 30, lastConfirmedAt: last.toISOString(), nextDueAt: new Date(+last + 90 * 86400000).toISOString(), responseDeadlineAt: new Date(+last + 120 * 86400000).toISOString(), status: 'Active' }
  }
  return ownerDb().life[user.id]
}
function audit(user, label) { ownerDb().events.unshift({ id: crypto.randomUUID(), ownerId: user.id, action: label, occurredAt: iso(), outcome: 'Success' }) }
const json = (value, status = 200) => HttpResponse.json(value, { status })

// All projections and mock limits are documented MOCK_ONLY; never a security or encryption service.
export const ownerHandlers = [http.all('*/api/v1/*', async ({ request }) => {
  try {
    const store = ownerDb(), url = new URL(request.url)
    const parts = url.pathname.split('/api/v1/')[1].split('/').map(decodeURIComponent), method = request.method
    const user = actor(request, parts[0] !== 'me')
    const input = ['POST', 'PUT', 'PATCH'].includes(method) && !request.headers.get('content-type')?.includes('multipart') ? await request.json().catch(() => ({})) : {}
    if (parts.join('/') === 'me' && method === 'GET') return json({ id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, roles: user.roles, hasPassword: Boolean(user.password), twoFactorEnabled: user.twoFactorEnabled, twoFactorMethod: user.twoFactorEnabled ? 'Email' : null, googleLinked: false })
    if (parts.join('/') === 'owner/step-up/request' && method === 'POST') {
      store.haltChallenges ||= {}
      const expiresAt = new Date(Date.now() + 5 * 60000).toISOString()
      store.haltChallenges[user.id] = { expiresAt }
      return json({ expiresAt })
    }
    if (parts[0] === 'owner' && parts[1] === 'handover-cases' && parts[3] === 'halt' && method === 'POST') {
      const record = store.cases.find(c => c.id === parts[2] && c.ownerId === user.id) || fail(404, 'Không tìm thấy hồ sơ.')
      if (!['Pending_Executor', 'Draft', 'Pending_Legal', 'Additional_Info'].includes(record.status)) fail(409, 'Trạng thái hồ sơ không cho phép dừng.')
      if (!input.reason?.trim() || input.reason.length > 1000) fail(400, 'Nhập lý do tối đa 1000 ký tự.')
      const challenge = store.haltChallenges?.[user.id]
      if (!challenge || Date.parse(challenge.expiresAt) <= Date.now() || input.otpCode !== DEMO_OTP) fail(400, 'OTP không hợp lệ hoặc đã hết hạn.', 'INVALID_OTP')
      delete store.haltChallenges[user.id]
      record.status = 'Cancelled'; record.haltedAt = iso(); record.reason = input.reason.trim()
      const vault = vaultFor(record.vaultId, user); vault.status = 'Active'; updated(vault)
      const life = lifeFor(user); life.status = 'Active'; life.lastConfirmedAt = iso(); life.nextDueAt = new Date(Date.now() + life.intervalDays * 86400000).toISOString()
      audit(user, 'Dừng khẩn cấp hồ sơ')
      return json({ caseId: record.id, caseNumber: 'MOCK-CASE', status: record.status, vaultId: vault.id, vaultStatus: vault.status, haltedAt: record.haltedAt, reason: record.reason })
    }
    if (parts.join('/') === 'owner/proof-of-life' && method === 'GET') return json({ ...lifeFor(user), serverNow: iso() })
    if (parts.join('/') === 'owner/proof-of-life/settings' && method === 'PUT') {
      const validation = validateLifeSettings(input.intervalDays, input.graceDays)
      if (validation) fail(400, validation)
      const life = lifeFor(user); Object.assign(life, { intervalDays: input.intervalDays, graceDays: input.graceDays, nextDueAt: new Date(Date.parse(life.lastConfirmedAt) + input.intervalDays * 86400000).toISOString(), responseDeadlineAt: new Date(Date.parse(life.lastConfirmedAt) + (input.intervalDays + input.graceDays) * 86400000).toISOString() })
      audit(user, 'Cập nhật chu kỳ xác nhận'); return json(life)
    }
    if (parts.join('/') === 'owner/proof-of-life/confirm' && method === 'POST') {
      const life = lifeFor(user); life.lastConfirmedAt = iso(); life.nextDueAt = new Date(Date.parse(life.lastConfirmedAt) + life.intervalDays * 86400000).toISOString(); life.responseDeadlineAt = new Date(Date.parse(life.nextDueAt) + life.graceDays * 86400000).toISOString(); life.status = 'Active'
      audit(user, 'Xác nhận còn hoạt động'); return json(life)
    }
    if (parts.join('/') === 'owner/handover-cases' && method === 'GET') return json(page(store.cases.filter(c => c.ownerId === user.id), url))
    if (parts[0] === 'handover-cases' && parts[2] === 'timeline' && method === 'GET') {
      const record = store.cases.find(c => c.id === parts[1] && c.ownerId === user.id) || fail(404, 'Không tìm thấy hồ sơ.')
      return json({ events: [{ id: 'open', label: 'Hệ thống mở yêu cầu xem xét', occurredAt: record.createdAt }, { id: 'current', label: record.status, occurredAt: record.createdAt }] })
    }
    if (parts[0] === 'owner' && parts[1] === 'handover-cases') fail(403, 'Chưa có contract step-up Owner. Không thể dừng hồ sơ.', 'OWNER_STEP_UP_REQUIRED')
    if (parts.join('/') === 'me/activity') {
      const ownEvents = store.events
        .filter(e => e.ownerId === user.id)
        .map(({ ownerId: _owner, ...event }) => ({
          ...event,
          timestamp: event.timestamp || event.occurredAt,
          result: event.result || event.outcome || 'Success',
          ipAddress: event.ipAddress || '14.232.180.42',
        }))
      if (ownEvents.length === 0 && !user.roles.includes('Owner')) {
        const nowMs = Date.now()
        return json(page([
          {
            id: `act-${user.id}-1`,
            action: 'Đăng nhập vào hệ thống',
            entityType: 'Session',
            entityId: user.id,
            resourceName: user.email,
            occurredAt: new Date(nowMs - 15 * 60000).toISOString(),
            timestamp: new Date(nowMs - 15 * 60000).toISOString(),
            outcome: 'Success',
            result: 'Success',
            ipAddress: '14.232.180.42',
          },
          {
            id: `act-${user.id}-2`,
            action: 'Xem danh sách thông báo',
            entityType: 'Notification',
            entityId: null,
            resourceName: 'Hộp thư thông báo',
            occurredAt: new Date(nowMs - 90 * 60000).toISOString(),
            timestamp: new Date(nowMs - 90 * 60000).toISOString(),
            outcome: 'Success',
            result: 'Success',
            ipAddress: '14.232.180.42',
          },
        ], url))
      }
      return json(page(ownEvents, url))
    }
    if (parts[0] === 'owner' && parts[1] === 'executors') {
      const vault = vaultFor(url.searchParams.get('vaultId'), user); return json(page(eligible(vault).filter(row => row.fullName.toLocaleLowerCase('vi-VN').includes((url.searchParams.get('search') || '').toLocaleLowerCase('vi-VN'))), url))
    }
    if (parts[0] === 'owner' && parts[1] === 'vaults' && parts[3] === 'access-log') {
      vaultFor(parts[2], user)
      const from = url.searchParams.get('from'), to = url.searchParams.get('to')
      if (from && !Number.isFinite(Date.parse(from)) || to && !Number.isFinite(Date.parse(to)) || from && to && Date.parse(from) > Date.parse(to)) fail(400, 'Khoảng ngày không hợp lệ.')
      return json(page(store.accessEvents.filter(event => event.vaultId === parts[2] && (!from || Date.parse(event.occurredAt) >= Date.parse(from)) && (!to || Date.parse(event.occurredAt) <= Date.parse(to))).map(({ vaultId: _vault, ...event }) => event), url))
    }
    if (parts[0] !== 'vaults') fail(404, 'Chưa có endpoint này trong mock contract Owner.')
    if (parts.length === 1) {
      if (method === 'GET') return json(page(store.vaults.filter(v => v.ownerId === user.id && v.status !== 'Removed').map(vaultSummary), url))
      if (method === 'POST') { name(input); const vault = { id: crypto.randomUUID(), ownerId: user.id, name: input.name.trim(), description: String(input.description || ''), status: 'Draft', version: crypto.randomUUID(), updatedAt: iso() }; store.vaults.push(vault); audit(user, 'Tạo kho lưu trữ'); return json(safeVault(vault), 201) }
    }
    const vault = vaultFor(parts[1], user)
    if (parts.length === 2) {
      if (method === 'GET') return json(safeVault(vault))
      editable(vault)
      if (method === 'PUT') { version(vault, input); name(input); Object.assign(vault, { name: input.name.trim(), description: String(input.description || '') }); return json(safeVault(updated(vault))) }
      if (method === 'DELETE') { if (store.cases.some(c => c.vaultId === vault.id && !['Completed', 'Cancelled', 'Rejected'].includes(c.status))) fail(409, 'Không thể gỡ kho khi có hồ sơ đang mở.'); vault.status = 'Removed'; return new HttpResponse(null, { status: 204 }) }
    }
    if (parts[2] === 'readiness') return json(readiness(vault))
    if (parts[2] === 'handover-instructions' && method === 'PUT') { editable(vault); return json(safeVault(saveInstructions(vault, input))) }
    if (parts[2] === 'activate' && method === 'POST') {
      if (vault.status !== 'Draft') fail(409, 'Chỉ kho Draft có thể được kích hoạt.')
      const result = readiness(vault); if (!result.ready) return json({ message: 'Kho chưa đủ điều kiện kích hoạt.', ...result }, 422)
      const current = store.executors[vault.id]?.current
      if (current && !eligible(vault).some(u => u.userId === current.userId)) fail(422, 'Người thi hành không còn đủ điều kiện. Vui lòng chỉ định người khác.', 'NO_ELIGIBLE_EXECUTOR')
      if (!store.executors[vault.id]?.current) { const candidate = eligible(vault)[0]; if (!candidate) fail(422, 'Không có Executor đủ điều kiện.', 'NO_ELIGIBLE_EXECUTOR'); assign(vault, candidate, 'SystemRandom') }
      vault.status = 'Active'; audit(user, 'Kích hoạt kho'); return json(safeVault(updated(vault)))
    }
    if (parts[2] === 'executor') {
      if (method === 'GET') return json(store.executors[vault.id] || { current: null, history: [] })
      editable(vault)
      if (method === 'PUT') { const candidate = eligible(vault).find(u => String(u.userId) === String(input.executorUserId)); if (!candidate) fail(422, 'Ứng viên không còn đủ điều kiện.'); if (store.executors[vault.id]?.current?.userId === candidate.userId) fail(409, 'Ứng viên đã được chỉ định.'); return json(assign(vault, candidate, 'OwnerNominated')) }
      if (method === 'DELETE') { const current = store.executors[vault.id]?.current; if (!current) fail(409, 'Chưa có assignment để thu hồi.'); const replacement = eligible(vault).find(u => u.userId !== current.userId); if (vault.status === 'Active' && !replacement) fail(422, 'Không có Executor thay thế.', 'NO_ELIGIBLE_EXECUTOR'); store.executors[vault.id].history.push({ ...current, status: 'Revoked' }); store.executors[vault.id].current = null; if (vault.status === 'Active') assign(vault, replacement, 'SystemRandom'); return json(store.executors[vault.id]) }
    }
    if (parts[2] === 'allocations') {
      const activeList = store.allocations.filter(a => a.vaultId === vault.id && a.status === 'Active')
      const dtoList = activeList.map(withAllocationDto)
      if (method === 'GET') {
        const vaultAssets = store.assets.filter(a => a.vaultId === vault.id && a.status !== 'Removed')
        const assets = vaultAssets.map(a => ({
          assetId: a.id,
          assetName: a.name,
          category: a.category,
          status: a.status,
          totalPercentage: Math.round(pointsFor(a.id)) / 100,
          allocations: dtoList.filter(x => x.assetId === a.id),
        }))
        return json({ vaultId: vault.id, items: dtoList, assets })
      }
      editable(vault); const record = activeList.find(a => a.id === parts[3]) || fail(404, 'Không tìm thấy phân bổ.')
      editableAsset(assetFor(vault.id, record.assetId))
      if (method === 'PUT') {
        version(record, input)
        const points = parsePercentage(input.percentage)
        if (!points) fail(422, 'Tỷ lệ phân bổ không hợp lệ.')
        if (pointsFor(record.assetId) - record.points + points > 10000) {
          fail(422, 'Tổng tỷ lệ phân bổ cho tài sản này không được vượt quá 100%.', 'ALLOCATION_EXCEEDS_100')
        }
        Object.assign(record, { points, percentage: points / 100 })
        return json(withAllocationDto(updated(record)))
      }
      if (method === 'DELETE') { record.status = 'Revoked'; return new HttpResponse(null, { status: 204 }) }
    }
    if (parts[2] === 'beneficiaries') {
      if (method === 'GET') return json({ items: store.allocations.filter(a => a.vaultId === vault.id && a.status === 'Active').map(withAllocationDto) })
      if (method === 'DELETE' && parts[3]) {
        editable(vault)
        const targetId = String(parts[3])
        const matching = store.allocations.filter(a => a.vaultId === vault.id && String(a.userId) === targetId && a.status === 'Active')
        if (!matching.length) fail(404, 'Không tìm thấy người thụ hưởng trong kho.')
        matching.forEach(a => { a.status = 'Revoked' })
        return new HttpResponse(null, { status: 204 })
      }
    }
    if (parts[2] === 'beneficiary-allocations' && method === 'POST') { editable(vault); return json({ items: allocation(vault, store.assets.filter(a => a.vaultId === vault.id && a.status === 'Active').map(a => a.id), input, user) }, 201) }
    if (parts[2] !== 'assets') fail(404, 'Không tìm thấy endpoint.')
    if (parts.length === 3) {
      if (method === 'GET') { const search = (url.searchParams.get('search') || '').toLowerCase(), category = url.searchParams.get('category'); return json(page(store.assets.filter(a => a.vaultId === vault.id && a.status !== 'Removed' && (!category || a.category === category) && (a.name + a.description).toLowerCase().includes(search)).map(assetSummary), url)) }
      editable(vault)
      if (method === 'POST') { name(input); if (!CATEGORY_LABELS[input.category]) fail(400, 'Chọn nhóm tài sản hợp lệ trong mock profile.'); if (input.secret) fail(422, 'Secret schema chưa được xác nhận, không nhận bí mật trong mock.'); const record = { id: crypto.randomUUID(), vaultId: vault.id, name: input.name.trim(), category: input.category, description: String(input.description || ''), hasSecret: false, maskedIdentifier: 'Không có thông tin bí mật', status: 'Active', version: crypto.randomUUID(), updatedAt: iso() }; store.assets.push(record); audit(user, 'Tạo hồ sơ tài sản'); return json(record, 201) }
    }
    const asset = assetFor(vault.id, parts[3])
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) { editable(vault); editableAsset(asset) }
    if (parts.length === 4) {
      if (method === 'GET') return json({ ...asset, handoverInstructions: asset.handoverInstructions ?? null })
      editable(vault)
      if (method === 'PUT') { version(asset, input); name(input); Object.assign(asset, { name: input.name.trim(), description: String(input.description || ''), category: input.category || asset.category }); return json(updated(asset)) }
      if (method === 'DELETE') { asset.status = 'Removed'; store.allocations.filter(a => a.assetId === asset.id).forEach(a => { a.status = 'Revoked' }); return new HttpResponse(null, { status: 204 }) }
    }
    if (parts[4] === 'secret') fail(403, 'Chưa có contract step-up Owner; không tải thông tin bí mật.', 'OWNER_STEP_UP_REQUIRED')
    if (parts[4] === 'handover-instructions' && method === 'PUT') return json(saveInstructions(asset, input))
    if (parts[4] === 'allocations' && method === 'POST') { editable(vault); return json({ items: allocation(vault, [asset.id], input, user) }, 201) }
    if (parts[4] === 'documents') {
      const files = store.documents.filter(d => d.assetId === asset.id)
      if (parts.length === 5 && method === 'GET') return json({ items: files.map(({ content: _content, ...metadata }) => metadata) })
      if (parts.length === 5 && method === 'POST') {
        editable(vault); const form = await request.formData(), file = form.get('file'), documentType = form.get('documentType')
        const error = validateDocument(file); if (error) fail(415, error)
        if (!['Will', 'OwnershipProof', 'Other'].includes(documentType)) fail(400, 'Chọn DocumentType hợp lệ.')
        const content = await file.arrayBuffer(), bytes = new Uint8Array(content), ext = file.name.split('.').pop().toLowerCase()
        if ((ext === 'pdf' && new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') || (ext === 'png' && ![137,80,78,71,13,10,26,10].every((n,i) => bytes[i] === n)) || (['jpg','jpeg'].includes(ext) && !(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255))) fail(415, 'Nội dung file không khớp định dạng khai báo.')
        const record = { id: crypto.randomUUID(), assetId: asset.id, name: file.name, size: file.size, contentType: file.type || 'application/octet-stream', documentType, createdAt: iso(), protection: 'MockOnly', content }
        store.documents.push(record); const { content: _content, ...metadata } = record; audit(user, 'Thêm tài liệu mẫu'); return json(metadata, 201)
      }
      if (parts.length === 6 && method === 'DELETE') { editable(vault); const index = store.documents.findIndex(f => f.id === parts[5] && f.assetId === asset.id); if (index < 0) fail(404, 'Không tìm thấy tài liệu.'); store.documents.splice(index, 1); return new HttpResponse(null, { status: 204 }) }
      if (parts[6] === 'content' && method === 'GET') { const file = files.find(f => f.id === parts[5]) || fail(404, 'Không tìm thấy tài liệu.'); return new HttpResponse(file.content, { headers: { 'Content-Type': file.contentType, 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name) } }) }
    }
    fail(404, 'Không tìm thấy endpoint.')
  } catch (error) {
    if (error instanceof MockFault) return json({ message: error.message, code: error.code }, error.status)
    throw error
  }
})]
