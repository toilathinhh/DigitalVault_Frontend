import { CATEGORY_LABELS, parsePercentage, validateLifeSettings } from '../utils/owner/rules'
import { auditActionLabel, auditTarget } from '../utils/auditLabels'
import { secretError } from '../utils/owner/secret'

const failure = (status, code, message) => Object.assign(new Error(message), { status, code })
const mismatch = () => failure(502, 'OWNER_CONTRACT_MISMATCH', 'Dữ liệu hệ thống chưa khớp định dạng được hỗ trợ.')
const invalid = message => failure(400, 'OWNER_INPUT_INVALID', message)
const unavailable = async () => { throw failure(501, 'OWNER_CAPABILITY_UNAVAILABLE', 'Chức năng này chưa được hỗ trợ trong chế độ API hiện tại.') }
export function ownerApiBase(base = '/api') {
  const clean = base.replace(/\/+$/, '')
  if (/^https?:\/\/[^/]+$/.test(clean)) return `${clean}/api/v1`
  return clean.endsWith('/v1') ? clean : `${clean || '/api'}/v1`
}
export function assertRemoteOwnerSession(token) {
  // Mixing guard only, never authentication/JWT signature verification (that belongs to Backend).
  if (typeof token !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || token.startsWith('mock-')) {
    throw failure(401, 'OWNER_REAL_AUTH_REQUIRED', 'Cần phiên đăng nhập API thật tương thích; không thể dùng phiên dữ liệu mô phỏng.')
  }
}
const id = value => { if (!/^[1-9]\d*$/.test(String(value))) throw mismatch(); return String(value) }
const vaultPath = v => `/vaults/${id(v)}`
const assetPath = (v, a) => `${vaultPath(v)}/assets${a == null ? '' : `/${id(a)}`}`
const paging = (p = {}) => ({ Page: p.page || 1, PageSize: p.pageSize || 20 })
function page(result, project) {
  if (!Array.isArray(result?.items) || !Number.isInteger(result.totalCount) || result.totalCount < 0) throw mismatch()
  return { ...result, items: result.items.map(project) }
}
const vault = dto => ({ id: id(dto.id), name: dto.name, description: dto.description, status: dto.status, assetCount: dto.assetCount, createdAt: dto.createdAt, updatedAt: dto.updatedAt, version: dto.version, ...('handoverInstructions' in dto ? { handoverInstructions: dto.handoverInstructions } : {}) })
function asset(dto) {
  return { id: id(dto.id), vaultId: id(dto.vaultId), name: dto.name, category: dto.category, description: dto.description, hasSecret: dto.hasSecret, allocatedPercentage: dto.allocatedPercentage, createdAt: dto.createdAt, updatedAt: dto.updatedAt, version: dto.version,
    // Current repository Get/Page only returns Active assets; an explicit future status stays fail-closed.
    status: Object.hasOwn(dto, 'status') ? dto.status : 'Active', maskedIdentifier: dto.hasSecret ? 'Thông tin bí mật chưa được tải' : 'Chưa có thông tin bí mật',
    ...('handoverInstructions' in dto ? { handoverInstructions: dto.handoverInstructions } : {}) }
}
function allocation(dto, vaultId, assetId) {
  const points = parsePercentage(dto.percentage); if (points == null) throw mismatch()
  return { id: id(dto.allocationId), userId: id(dto.beneficiaryId), vaultId: id(vaultId), assetId: id(assetId), fullName: dto.beneficiaryName, email: dto.beneficiaryEmail, percentage: dto.percentage, points, version: dto.version, status: 'Active' }
}
const document = dto => ({ id: id(dto.id), assetId: id(dto.assetId), name: dto.fileName, size: dto.sizeBytes, contentType: dto.contentType, documentType: dto.documentType, createdAt: dto.uploadedAt })
const assignment = dto => dto == null ? null : ({ id: id(dto.assignmentId), userId: id(dto.executorId), fullName: dto.executorName, method: dto.assignmentMethod, status: dto.status, assignedAt: dto.assignedAt, acceptDeadline: dto.acceptDeadline, respondedAt: dto.respondedAt, endedAt: dto.endedAt, endReason: dto.endReason })
const caseRow = dto => ({ id: id(dto.id), vaultId: id(dto.vaultId), vaultName: dto.vaultName, status: dto.status, requestType: dto.requestType, createdAt: dto.initiatedAt, submittedAt: dto.submittedAt, completedAt: dto.completedAt })
const auditRow = dto => ({ id: id(dto.id), occurredAt: dto.timestamp, actionCode: dto.action, action: auditActionLabel(dto.action), outcome: dto.result, actorName: dto.actorName, resourceName: auditTarget(dto) })
const vaultAccessRow = dto => ({ ...auditRow(dto), resourceName: typeof dto.entityName === 'string' && dto.entityName.trim() ? dto.entityName : null })
function metadata(input, isAsset, update = false) {
  const description = input.description ?? null
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 100 || input.name.includes('\0')) throw invalid('Tên bắt buộc, tối đa 100 ký tự.')
  if (description != null && (typeof description !== 'string' || description.trim().length > (isAsset ? 1000 : 500) || description.includes('\0'))) throw invalid('Mô tả vượt giới hạn hoặc chứa ký tự không hợp lệ.')
  if (update && !input.version) throw invalid('Cần tải lại phiên bản dữ liệu trước khi lưu.')
  const error = isAsset && secretError(input.secret)
  if (error) throw invalid(error)
  return { name: input.name.trim(), description, ...(isAsset ? { category: input.category, ...(Object.hasOwn(input, 'secret') && input.secret !== undefined ? { secret: input.secret == null ? null : { ...input.secret } } : {}) } : {}), ...(update ? { version: input.version } : {}) }
}
function percentInput(input, update = false) {
  const points = parsePercentage(input.percentage)
  if (!points) throw invalid('Tỷ lệ phải lớn hơn 0, không vượt 100% và có tối đa hai chữ số thập phân.')
  return { ...(update ? { version: input.version } : { email: input.email }), percentage: points / 100 }
}
function instructions(input) {
  if (input.instructions != null && (typeof input.instructions !== 'string' || input.instructions.length > 4000)) throw invalid('Hướng dẫn tối đa 4000 ký tự.')
  if (!input.version) throw invalid('Cần tải lại phiên bản dữ liệu trước khi lưu.')
  return { instructions: input.instructions ?? null, version: input.version }
}

// Transport is the existing Axios request, not a second auth client. DTO tests use a local seam.
export function createDeployedOwnerApi(request) {
  const get = (path, params, signal) => request('get', path, undefined, { params, signal })
  const write = (method, path, input) => request(method, path, input)
  async function collect(path, project, signal) {
    const items = []
    for (let index = 1; ; index++) {
      const result = page(await get(path, { Page: index, PageSize: 100 }, signal), project)
      if (!result.items.length && items.length < result.totalCount) throw mismatch()
      items.push(...result.items); const totalCount = result.totalCount
      if (items.length >= totalCount) return { items, totalCount }
    }
  }
  const cases = (params, signal) => get('/owner/handover-cases', paging(params), signal).then(result => page(result, caseRow))
  const api = {
    dashboard: async signal => {
      const dto = await get('/owner/dashboard', undefined, signal)
      const counts = [dto?.vaultCount, dto?.assetCount, dto?.beneficiaryCount, dto?.openHandoverCases, dto?.allocation?.fully, dto?.allocation?.partially, dto?.allocation?.unallocated, dto?.executor?.vaultsWithExecutor, dto?.executor?.vaultsWithoutExecutor]
      const life = dto?.proofOfLife
      const date = value => value === null || typeof value === 'string' && Number.isFinite(Date.parse(value))
      if (counts.some(value => !Number.isInteger(value) || value < 0) || !life || typeof life.status !== 'string' || !Number.isInteger(life.intervalDays) || !Number.isInteger(life.graceDays) || !date(life.lastConfirmedAt) || !date(life.nextDueAt)) throw mismatch()
      return dto
    },
    readiness: async (v, signal) => {
      const dto = await get(`${vaultPath(v)}/readiness`, undefined, signal)
      if (typeof dto?.isReady !== 'boolean' || !Array.isArray(dto.items)) throw mismatch()
      return dto
    },
    beneficiaries: async (v, signal) => {
      const rows = await get(`${vaultPath(v)}/beneficiaries`, undefined, signal)
      if (!Array.isArray(rows)) throw mismatch()
      return rows
    },
    secret: async (v, a, signal) => {
      const dto = await get(`${assetPath(v, a)}/secret`, undefined, signal)
      if (dto?.secret == null || secretError(dto.secret)) throw mismatch()
      return { secret: dto.secret }
    },
    vaults: (params = {}, signal) => get('/vaults', { ...paging(params), ...(params.status ? { Status: params.status } : {}) }, signal).then(result => page(result, vault)),
    vault: (v, signal) => get(vaultPath(v), undefined, signal).then(vault),
    createVault: async input => vault(await write('post', '/vaults', metadata(input, false))),
    updateVault: async (v, input) => vault(await write('put', vaultPath(v), metadata(input, false, true))),
    removeVault: v => write('delete', vaultPath(v)),
    saveVaultInstructions: async (v, input) => vault(await write('put', `${vaultPath(v)}/handover-instructions`, instructions(input))),
    assets: async (v, params = {}, signal) => {
      if (!params.search && !params.category) return page(await get(assetPath(v), paging(params), signal), asset)
      // shortcut: deployed list has no search/category queries; filter owned metadata across pages.
      const all = await collect(assetPath(v), asset, signal), needle = (params.search || '').toLocaleLowerCase('vi-VN')
      const matches = all.items.filter(a => (!params.category || a.category === params.category) && `${a.name || ''} ${a.description || ''}`.toLocaleLowerCase('vi-VN').includes(needle))
      const { Page, PageSize } = paging(params)
      return { items: matches.slice((Page - 1) * PageSize, Page * PageSize), totalCount: matches.length, page: Page, pageSize: PageSize }
    },
    // The catalog is the CreateAssetRequest.category enum in Swagger.
    assetTypes: () => Object.entries(CATEGORY_LABELS).map(([id, name]) => ({ id, name, active: true })),
    assetOptions: (v, signal) => collect(assetPath(v), asset, signal),
    asset: (v, a, signal) => get(assetPath(v, a), undefined, signal).then(asset),
    createAsset: async (v, input, options = {}) => {
      if (options.files?.length) throw invalid('Tạo tài sản trước, sau đó tải tài liệu ở mục Tài liệu pháp lý.')
      const body = metadata(input, true)
      return asset(await (options.signal ? request('post', assetPath(v), body, { signal: options.signal }) : write('post', assetPath(v), body)))
    },
    updateAsset: async (v, a, input) => asset(await write('put', assetPath(v, a), metadata(input, true, true))),
    removeAsset: (v, a) => write('delete', assetPath(v, a)),
    saveAssetInstructions: async (v, a, input) => asset(await write('put', `${assetPath(v, a)}/handover-instructions`, instructions(input))),
    allocations: async (v, signal) => {
      const result = await get(`${vaultPath(v)}/allocations`, undefined, signal)
      if (!Array.isArray(result.assets)) throw mismatch()
      return { items: result.assets.flatMap(a => { if (!Array.isArray(a.allocations)) throw mismatch(); return a.allocations.map(row => allocation(row, v, a.assetId)) }) }
    },
    allocate: async (v, a, input) => ({ items: [allocation(await write('post', `${assetPath(v, a)}/allocations`, percentInput(input)), v, a)] }),
    allocateVault: async (v, input) => ({ items: (await write('post', `${vaultPath(v)}/beneficiary-allocations`, percentInput(input))).map(row => allocation(row.allocation, v, row.assetId)) }),
    updateAllocation: async (v, a, input) => write('put', `${vaultPath(v)}/allocations/${id(a)}`, percentInput(input, true)),
    revokeAllocation: (v, a) => write('delete', `${vaultPath(v)}/allocations/${id(a)}`),
    executor: async (v, signal) => { const result = await get(`${vaultPath(v)}/executor`, undefined, signal); if (!Object.hasOwn(result, 'current') || result.current === undefined || !Array.isArray(result.history)) throw mismatch(); return { current: assignment(result.current), history: result.history.map(assignment), pendingInvitation: result.pendingInvitation ?? null, latestInvitation: result.latestInvitation ?? null } },
    candidates: async (v, params = {}, signal) => get('/owner/executors/eligible', { VaultId: id(v), Search: params.search || undefined, ...paging(params) }, signal).then(result => page(result, row => ({ userId: id(row.userId), fullName: row.fullName }))),
    nominate: (v, userId) => write('put', `${vaultPath(v)}/executor`, { executorUserId: Number(id(userId)) }),
    revokeExecutor: v => write('delete', `${vaultPath(v)}/executor`),
    requestHaltOtp: options => request('post', '/owner/step-up/request', undefined, options),
    haltCase: async (c, input, options) => {
      if (!input.reason?.trim() || input.reason.length > 1000 || !/^\d{6}$/.test(input.otpCode)) throw invalid('Nhập lý do tối đa 1000 ký tự và mã OTP 6 chữ số.')
      return request('post', `/owner/handover-cases/${id(c)}/halt`, { reason: input.reason.trim(), otpCode: input.otpCode }, options)
    },
    life: signal => get('/owner/proof-of-life', undefined, signal),
    saveLife: async input => { const error = validateLifeSettings(input.intervalDays, input.graceDays, false); if (error) throw invalid(error); return write('put', '/owner/proof-of-life/settings', { intervalDays: input.intervalDays, graceDays: input.graceDays }) },
    confirmLife: () => write('post', '/owner/proof-of-life/confirm'),
    documents: async (v, a, signal) => ({ items: (await get(`${assetPath(v, a)}/documents`, undefined, signal)).map(document) }),
    upload: async (v, a, file, documentType, options = {}) => { const body = new FormData(); body.append('File', file); body.append('DocumentType', documentType); return document(await request('post', `${assetPath(v, a)}/documents`, body, options)) },
    download: (v, a, d, signal) => request('get', `${assetPath(v, a)}/documents/${id(d)}/content`, undefined, { responseType: 'blob', signal }),
    removeDocument: (v, a, d) => write('delete', `${assetPath(v, a)}/documents/${id(d)}`),
    activity: (params, signal) => get('/me/activity', paging(params), signal).then(result => page(result, auditRow)),
    accessLog: (v, params = {}, signal) => get(`/owner/vaults/${id(v)}/access-log`, { ...paging(params), ...(params.from ? { From: params.from } : {}), ...(params.to ? { To: params.to } : {}) }, signal).then(result => page(result, vaultAccessRow)),
    cases,
    caseOptions: signal => collect('/owner/handover-cases', caseRow, signal),
    profile: async signal => { const result = await get('/me', undefined, signal); return { id: id(result.id), fullName: result.fullName, email: result.email, phone: result.phone, roles: result.roles, hasPassword: result.hasPassword, twoFactorEnabled: result.twoFactorEnabled, twoFactorMethod: result.twoFactorMethod, googleLinked: result.googleLinked } },
    activateVault: unavailable,
  }
  api.timeline = async (caseId, signal) => {
    const rows = await get(`/handover-cases/${id(caseId)}/timeline`, undefined, signal)
    if (!Array.isArray(rows)) throw mismatch()
    return { events: rows.map(row => ({ id: id(row.historyId), label: row.action, fromStatus: row.fromStatus, toStatus: row.toStatus, actorName: row.actorName, reason: row.reason, occurredAt: row.occurredAt })) }
  }
  return api
}
