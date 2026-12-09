import { http, HttpResponse } from 'msw'
import { db } from '../db'
import { userFromRequest } from '../helpers'

const API = '*/api/v1/admin'

function problem(status, code, detail) {
  return HttpResponse.json({ status, title: detail, detail, code }, { status })
}

function adminFrom(request) {
  const user = userFromRequest(request)
  if (!user) return { err: problem(401, 'UNAUTHENTICATED', 'Unauthorized') }
  if (!user.roles.includes('Admin')) return { err: problem(403, 'FORBIDDEN', 'Forbidden') }
  return { user }
}

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 3600000).toISOString()
}

function createInitialState() {
  return {
    alerts: [
      {
        alertId: 501,
        ruleCode: 'BRUTE_FORCE_LOGIN',
        severity: 'Critical',
        status: 'Open',
        userId: 5,
        userEmail: 'locked@example.com',
        vaultId: null,
        details: 'Phát hiện 10 lần đăng nhập thất bại liên tiếp từ địa chỉ IP 203.113.152.14 trong vòng 5 phút.',
        createdAt: hoursAgo(1),
        resolvedBy: null,
        resolvedByName: null,
        resolvedAt: null,
        resolutionNote: null,
      },
      {
        alertId: 502,
        ruleCode: 'RAPID_STEP_UP_FAILURE',
        severity: 'High',
        status: 'Open',
        userId: 4,
        userEmail: 'beneficiary@example.com',
        vaultId: 1,
        details: 'Nhập sai mã OTP xác thực bước hai 4 lần liên tiếp khi truy cập tài sản bàn giao.',
        createdAt: hoursAgo(4),
        resolvedBy: null,
        resolvedByName: null,
        resolvedAt: null,
        resolutionNote: null,
      },
      {
        alertId: 503,
        ruleCode: 'UNUSUAL_IP_ACCESS',
        severity: 'Medium',
        status: 'Resolved',
        userId: 1,
        userEmail: 'owner@example.com',
        vaultId: 1,
        details: 'Tài khoản Chủ sở hữu đăng nhập từ vị trí địa lý mới tại TP.HCM.',
        createdAt: hoursAgo(20),
        resolvedBy: 99,
        resolvedByName: 'Quản trị Hệ thống',
        resolvedAt: hoursAgo(18),
        resolutionNote: 'Đã liên hệ xác minh với chủ sở hữu qua điện thoại, xác nhận thao tác hợp lệ.',
      },
      {
        alertId: 504,
        ruleCode: 'PRIVILEGE_ESCALATION_ATTEMPT',
        severity: 'Low',
        status: 'Resolved',
        userId: 2,
        userEmail: 'executor@example.com',
        vaultId: null,
        details: 'Yêu cầu truy cập API quản trị ngoài phạm vi vai trò Người thi hành đã bị hệ thống từ chối.',
        createdAt: hoursAgo(48),
        resolvedBy: 99,
        resolvedByName: 'Quản trị Hệ thống',
        resolvedAt: hoursAgo(46),
        resolutionNote: 'Do bấm nhầm đường dẫn cũ, quyền truy cập đã được hệ thống chặn đúng quy định.',
      },
    ],
    integrations: [
      {
        code: 'SMTP_EMAIL',
        displayName: 'Dịch vụ gửi Email & OTP (SMTP)',
        provider: 'SendGrid / SMTP Relay',
        isEnabled: true,
        lastCheckedAt: hoursAgo(2),
        lastCheckStatus: 'Healthy',
      },
      {
        code: 'EKYC_PROVIDER',
        displayName: 'Xác minh danh tính điện tử (eKYC)',
        provider: 'VNPT eKYC Adapter',
        isEnabled: true,
        lastCheckedAt: hoursAgo(6),
        lastCheckStatus: 'Healthy',
      },
      {
        code: 'DIGITAL_SIGNATURE',
        displayName: 'Dịch vụ chữ ký số & SmartCA',
        provider: 'Mock CA Provider',
        isEnabled: true,
        lastCheckedAt: hoursAgo(12),
        lastCheckStatus: 'Healthy',
      },
      {
        code: 'CLOUD_BACKUP',
        displayName: 'Sao lưu mã hóa đám mây',
        provider: 'AWS S3 (Singapore)',
        isEnabled: false,
        lastCheckedAt: null,
        lastCheckStatus: null,
      },
    ],
    auditLogs: [
      {
        logId: 9001,
        actorUserId: 5,
        actorName: 'Tài khoản bị khóa',
        actorEmail: 'locked@example.com',
        timestamp: hoursAgo(1),
        action: 'LOGIN_FAILED',
        entityType: 'Session',
        entityId: null,
        result: 'Failure',
        ipAddress: '203.113.152.14',
      },
      {
        logId: 9002,
        actorUserId: 1,
        actorName: 'Nguyễn Minh Owner',
        actorEmail: 'owner@example.com',
        timestamp: hoursAgo(3),
        action: 'ALLOCATE_BENEFICIARY',
        entityType: 'Vault',
        entityId: 1,
        result: 'Success',
        ipAddress: '14.232.180.42',
      },
      {
        logId: 9003,
        actorUserId: 2,
        actorName: 'Trần Thi Hành',
        actorEmail: 'executor@example.com',
        timestamp: hoursAgo(5),
        action: 'SUBMIT_HANDOVER_CASE',
        entityType: 'HandoverCase',
        entityId: 12,
        entityName: 'HS-2026-012 · Kho đầu tư', // BE trả tên; null thì FE hiện "Loại #id"
        result: 'Success',
        ipAddress: '113.161.78.20',
      },
      {
        logId: 9004,
        actorUserId: 3,
        actorName: 'Lê Thẩm Định',
        actorEmail: 'verifier@example.com',
        timestamp: hoursAgo(8),
        action: 'APPROVE_HANDOVER_CASE',
        entityType: 'HandoverCase',
        entityId: 12,
        result: 'Success',
        ipAddress: '27.72.90.11',
      },
      {
        logId: 9005,
        actorUserId: 4,
        actorName: 'Phạm Thụ Hưởng',
        actorEmail: 'beneficiary@example.com',
        timestamp: hoursAgo(10),
        action: 'ACCESS_ADMIN_USERS',
        entityType: 'User',
        entityId: 1,
        result: 'Denied',
        ipAddress: '171.244.140.5',
      },
      {
        logId: 9006,
        actorUserId: 99,
        actorName: 'Quản trị Hệ thống',
        actorEmail: 'admin@example.com',
        timestamp: hoursAgo(15),
        action: 'LOCK_USER',
        entityType: 'User',
        entityId: 5,
        result: 'Success',
        ipAddress: '14.232.180.42',
      },
    ],
  }
}

let state = createInitialState()

export function resetAdminMonitoringMock() {
  state = createInitialState()
}

export const adminMonitoringHandlers = [
  http.get(`${API}/security-alerts`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const url = new URL(request.url)
    const severity = url.searchParams.get('Severity') || ''
    const status = url.searchParams.get('Status') || ''
    const page = Math.max(1, Number(url.searchParams.get('Page')) || 1)
    const pageSize = Math.max(1, Number(url.searchParams.get('PageSize')) || 20)

    const filtered = state.alerts.filter(
      (a) => (!severity || a.severity === severity) && (!status || a.status === status),
    )
    return HttpResponse.json({
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      totalCount: filtered.length,
    })
  }),

  http.post(`${API}/security-alerts/:alertId/resolve`, async ({ request, params }) => {
    const { user, err } = adminFrom(request)
    if (err) return err
    const alert = state.alerts.find((a) => a.alertId === Number(params.alertId))
    if (!alert) return problem(404, 'NOT_FOUND', 'Không tìm thấy cảnh báo bảo mật.')
    if (alert.status === 'Resolved') {
      return problem(409, 'ALERT_ALREADY_RESOLVED', 'Cảnh báo này đã được xử lý trước đó.')
    }
    const body = await request.json().catch(() => ({}))
    const note = String(body.note ?? '').trim()
    if (!note) return problem(400, 'VALIDATION_FAILED', 'Vui lòng nhập ghi chú xử lý.')

    const adminUser = db().users.find((u) => u.id === user.id) || user
    alert.status = 'Resolved'
    alert.resolvedBy = adminUser.id
    alert.resolvedByName = adminUser.fullName
    alert.resolvedAt = new Date().toISOString()
    alert.resolutionNote = note
    return HttpResponse.json({ ...alert })
  }),

  http.get(`${API}/integrations`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    return HttpResponse.json(state.integrations.map((it) => ({ ...it })))
  }),

  http.post(`${API}/integrations/:code/check`, ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const item = state.integrations.find((it) => it.code === decodeURIComponent(params.code))
    if (!item) return problem(404, 'NOT_FOUND', 'Không tìm thấy dịch vụ tích hợp.')
    const checkedAt = new Date().toISOString()
    const healthy = Boolean(item.isEnabled)
    const status = healthy ? 'Healthy' : 'Disabled'
    item.lastCheckedAt = checkedAt
    item.lastCheckStatus = status
    return HttpResponse.json({
      code: item.code,
      provider: item.provider,
      healthy,
      status,
      message: healthy
        ? `Kết nối tới ${item.provider} hoạt động ổn định (độ trễ 42ms).`
        : `Dịch vụ ${item.displayName} hiện đang tắt cấu hình nên không thể kết nối.`,
      checkedAt,
    })
  }),

  http.get(`${API}/audit-logs`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const url = new URL(request.url)
    const actorUserId = url.searchParams.get('ActorUserId')
    const action = (url.searchParams.get('Action') || '').trim().toLowerCase()
    const entityType = (url.searchParams.get('EntityType') || '').trim().toLowerCase()
    const entityId = url.searchParams.get('EntityId')
    const outcome = (url.searchParams.get('Outcome') || '').trim().toLowerCase()
    const from = url.searchParams.get('From')
    const to = url.searchParams.get('To')
    const page = Math.max(1, Number(url.searchParams.get('Page')) || 1)
    const pageSize = Math.max(1, Number(url.searchParams.get('PageSize')) || 20)

    const filtered = state.auditLogs.filter((log) => {
      if (actorUserId && log.actorUserId !== Number(actorUserId)) return false
      if (action && !String(log.action || '').toLowerCase().includes(action)) return false
      if (entityType && !String(log.entityType || '').toLowerCase().includes(entityType)) return false
      if (entityId && log.entityId !== Number(entityId)) return false
      if (outcome && String(log.result || '').toLowerCase() !== outcome) return false
      if (from && Date.parse(log.timestamp) < Date.parse(from)) return false
      if (to && Date.parse(log.timestamp) > Date.parse(to)) return false
      return true
    })

    return HttpResponse.json({
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      totalCount: filtered.length,
    })
  }),

  http.get(`${API}/audit-logs/:id`, ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const log = state.auditLogs.find((item) => item.logId === Number(params.id))
    if (!log) return problem(404, 'NOT_FOUND', 'Không tìm thấy bản ghi nhật ký kiểm toán.')
    return HttpResponse.json({ ...log })
  }),
]
