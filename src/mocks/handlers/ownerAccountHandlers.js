import { issueMockTokens, revokeMockSession } from '../sessions'
import { http, HttpResponse } from 'msw'
import { db, DEMO_OTP, DEMO_RECOVERY_CODE, persist } from '../db'
import { ownerDb } from '../ownerDb'
import { hasMockPassword, matchesMockPassword, setMockPassword } from '../passwords'
import { userFromRequest } from '../helpers'
import { validateNewPassword } from '../../utils/validators'

const json = value => HttpResponse.json(value)
const error = (status, message) => HttpResponse.json({ message }, { status })
function profile(user) {
  return { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, roles: user.roles, hasPassword: hasMockPassword(user), twoFactorEnabled: Boolean(user.twoFactorMethod), twoFactorMethod: user.twoFactorMethod, googleLinked: false }
}
const rotate = user => issueMockTokens(user, { invalidateAll: true })
function recordAccountActivity(user, action, entityType = 'Account') {
  const now = new Date().toISOString()
  ownerDb().events.unshift({
    id: crypto.randomUUID(),
    ownerId: user.id,
    action,
    entityType,
    entityId: user.id,
    resourceName: user.email,
    occurredAt: now,
    timestamp: now,
    outcome: 'Success',
    result: 'Success',
    ipAddress: '14.232.180.42',
  })
}

// In-memory synthetic security fixtures; never store OTP, password drafts or recovery codes in browser storage.
export const ownerAccountHandlers = [http.all('*/api/v1/me/*', async ({ request }) => {
  const user = userFromRequest(request)
  if (!user || user.status !== 'Active') return error(401, 'Phiên đăng nhập không hợp lệ.')
  const path = new URL(request.url).pathname.split('/me/')[1], method = request.method
  const input = ['POST', 'PUT'].includes(method) ? await request.json().catch(() => ({})) : {}
  if (path === 'password/request-code' || path === '2fa/email/setup' || path === '2fa/disable/request-code') return new HttpResponse(null, { status: 204 })
  if (path === 'password' && ['POST', 'PUT'].includes(method)) {
    if (method === 'PUT' && !await matchesMockPassword(user, input.currentPassword) || method === 'POST' && input.code !== DEMO_OTP) return error(400, 'Mật khẩu hoặc mã xác thực không hợp lệ.')
    const validation = validateNewPassword(input.newPassword); if (validation) return error(400, validation)
    await setMockPassword(user, input.newPassword)
    recordAccountActivity(user, method === 'PUT' ? 'Đổi mật khẩu tài khoản' : 'Thiết lập mật khẩu mới', 'Security')
    return json(rotate(user))
  }
  if (path === '2fa' && method === 'GET') return json({ enabled: Boolean(user.twoFactorMethod), method: user.twoFactorMethod, recoveryCodesRemaining: user.mockRecoveryAvailable === false ? 0 : 1, totpSetupPending: Boolean(user.mockTotpSetup) })
  if (path === '2fa/totp/setup') {
    if (hasMockPassword(user) && !await matchesMockPassword(user, input.password)) return error(400, 'Mật khẩu không hợp lệ.')
    user.mockTotpSetup = true
    return json({
      manualKey: 'JBSWY3DPEHPK3PXP',
      otpauthUri: `otpauth://totp/AeternaVault:${encodeURIComponent(user.email)}?secret=JBSWY3DPEHPK3PXP&issuer=AeternaVault`,
    })
  }
  if (['2fa/email/enable', '2fa/totp/enable', '2fa/disable'].includes(path)) {
    if (input.code !== DEMO_OTP && !(path === '2fa/disable' && input.code === DEMO_RECOVERY_CODE && user.mockRecoveryAvailable !== false)) return error(400, 'Mã xác thực không hợp lệ.')
    if (path === '2fa/disable' && hasMockPassword(user) && !await matchesMockPassword(user, input.password)) return error(400, 'Mật khẩu không hợp lệ.')
    if (path === '2fa/totp/enable' && !user.mockTotpSetup) return error(409, 'Chưa thiết lập TOTP.')
    user.twoFactorEnabled = path !== '2fa/disable'; user.twoFactorMethod = path === '2fa/disable' ? null : path.includes('totp') ? 'Totp' : 'Email'; delete user.mockTotpSetup
    user.mockRecoveryAvailable = path !== '2fa/disable'
    recordAccountActivity(
      user,
      path === '2fa/disable' ? 'Tắt xác thực hai lớp (2FA)' : `Bật xác thực hai lớp (${path.includes('totp') ? 'TOTP' : 'Email'})`,
      'Security',
    )
    const tokens = rotate(user)
    return json(path === '2fa/disable' ? tokens : { tokens, recoveryCodes: [DEMO_RECOVERY_CODE] })
  }
  if (path === 'sessions' && method === 'GET') {
    const current = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    return json((db().sessions || []).filter(s => s.userId === user.id).map(s => ({
      id: s.id,
      ip: s.ip || '14.232.180.42',
      userAgent: s.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      expiresAt: s.expiresAt,
      isCurrent: s.accessToken === current,
    })))
  }
  if (path.startsWith('sessions/') && method === 'DELETE') {
    const session = db().sessions?.find(s => s.id === path.split('/')[1] && s.userId === user.id)
    if (!session) return error(404, 'Không tìm thấy phiên.')
    revokeMockSession(session)
    recordAccountActivity(user, 'Thu hồi phiên đăng nhập', 'Session')
    return new HttpResponse(null, { status: 204 })
  }
  // Let the Owner activity adapter handle /me/activity.
}), http.put('*/api/v1/me', async ({ request }) => {
  const user = userFromRequest(request)
  if (!user) return error(401, 'Phiên đăng nhập không hợp lệ.')
  const input = await request.json()
  if (typeof input.fullName !== 'string' || input.fullName.trim().length < 2 || input.fullName.trim().length > 100 || (input.phone?.length ?? 0) > 20) return error(400, 'Thông tin không hợp lệ.')
  user.fullName = input.fullName.trim(); user.phone = input.phone || null
  persist()
  recordAccountActivity(user, 'Cập nhật thông tin hồ sơ cá nhân', 'Profile')
  return json(profile(user))
})]
