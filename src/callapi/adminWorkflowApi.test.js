import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import * as api from './adminApi'
import { db } from '../mocks/db'
import { issueMockTokens } from '../mocks/sessions'
import { saveTokens } from '../utils/tokenStorage'
import { adminWorkflowDb } from '../mocks/adminWorkflowDb'

const base = '/api/v1/admin'
const operations = [
  ['GET', '/handover-cases', () => api.listHandoverCases({ status: 'Approved', page: 2, pageSize: 10 }), null],
  ['GET', '/handover-cases/12', () => api.getHandoverCase(12), null],
  ['POST', '/handover-cases/12/reassign-executor', () => api.reassignExecutor(12, { executorUserId: null, reason: 'Lý do' }), { executorUserId: null, reason: 'Lý do' }],
  ['POST', '/handover-cases/12/reassign-verifier', () => api.reassignVerifier(12, 'Lý do'), { reason: 'Lý do' }],
  ['POST', '/handover-cases/12/cancel', () => api.cancelHandoverCase(12, 'Lý do'), { reason: 'Lý do' }],
  ['GET', '/settings', () => api.listSettings(), null],
  ['PUT', '/settings/handover.coolingOffHours', () => api.updateSetting('handover.coolingOffHours', '48'), { value: '48' }],
  ['GET', '/settings/encryption', () => api.getEncryptionPolicy(), null],
  ['PUT', '/settings/encryption', () => api.updateEncryptionPolicy({ activeKekVersion: 2 }), { activeKekVersion: 2 }],
  ['GET', '/settings/backup', () => api.getBackupPolicy(), null],
  ['PUT', '/settings/backup', () => api.updateBackupPolicy({ lastRecordedBackupAt: null }), { lastRecordedBackupAt: null }],
  ['GET', '/settings/dead-man-switch', () => api.getDeadManSwitchPolicy(), null],
  ['PUT', '/settings/dead-man-switch', () => api.updateDeadManSwitchPolicy({ coolingOffHours: 0 }), { coolingOffHours: 0 }],
]

describe('13 Admin workflow API contracts', () => {
  it('uses request types from the verified backend enum in synthetic cases', () => {
    const types = ['Manual', 'ExecutorReport', 'DeadManSwitch', 'AdminOpened']
    expect(adminWorkflowDb().cases.every(row => types.includes(row.requestType))).toBe(true)
  })
  it.each(operations)('%s %s preserves method/path/body/nullable response', async (method, path, call, body) => {
    const seen = []
    server.use(http.all('*/api/v1/*', async ({ request }) => {
      const url = new URL(request.url)
      seen.push({ method: request.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body: method === 'GET' ? null : await request.json() })
      return HttpResponse.json({ version: 'version-from-server', executorId: null })
    }))
    expect(await call()).toEqual({ version: 'version-from-server', executorId: null })
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ method, path: base + path, body })
    if (path === '/handover-cases') expect(seen[0].query).toEqual({ Status: 'Approved', Page: '2', PageSize: '10' })
  })

  it('preserves business errors without retry or role fallback', async () => {
    let calls = 0
    server.use(http.post('*/api/v1/admin/handover-cases/12/cancel', () => {
      calls++
      return HttpResponse.json({ code: 'HANDOVER_INVALID_STATE' }, { status: 409 })
    }))
    await expect(api.cancelHandoverCase(12, 'Reason')).rejects.toMatchObject({ status: 409, code: 'HANDOVER_INVALID_STATE' })
    expect(calls).toBe(1)
  })

  it.each(operations)('%s %s denies anonymous and non-Admin through mock role boundaries', async (_method, _path, call) => {
    await expect(call()).rejects.toMatchObject({ status: 401 })
    saveTokens(issueMockTokens(db().users.find(u => u.email === 'executor@example.com')))
    await expect(call()).rejects.toMatchObject({ status: 403 })
  })
})
