import axiosClient, { ApiError } from './axiosClient'
import { getSessionRevision } from '../utils/tokenStorage'
import { validateFullName, validateNewPassword, validatePhone } from '../utils/validators'

async function request(method, path, data, config) {
  const revision = getSessionRevision()
  const response = await axiosClient.request({ method, url: '/me' + path, data, ...config })
  if (revision !== getSessionRevision()) {
    throw Object.assign(new ApiError(401, 'Phiên đăng nhập đã thay đổi.'), { code: 'SESSION_CHANGED' })
  }
  return response.data
}

function normalizeActivityEntry(dto) {
  const entityLabel = dto.entityType
    ? `${dto.entityType}${dto.entityId != null && dto.entityId !== '' ? ` #${dto.entityId}` : ''}`
    : null
  return {
    id: String(dto.id),
    occurredAt: dto.timestamp || dto.occurredAt || null,
    action: dto.action || 'Hoạt động tài khoản',
    resourceName: dto.resourceName || entityLabel || 'Tài khoản cá nhân',
    entityType: dto.entityType || null,
    entityId: dto.entityId ?? null,
    outcome: dto.result || dto.outcome || 'Success',
    ipAddress: dto.ipAddress || dto.ip || null,
  }
}

/**
 * Tầng gọi API `/api/v1/me/*` dùng chung cho mọi vai trò theo Swagger BE thật.
 * Hỗ trợ: Hồ sơ cá nhân, Đổi/thiết lập mật khẩu, 2FA (TOTP/Email), Phiên đăng nhập và Nhật ký cá nhân.
 */
export const accountApi = {
  getProfile: (signal) => request('get', '', undefined, { signal }),

  updateProfile: (input) => {
    const nameErr = validateFullName(input?.fullName)
    if (nameErr) return Promise.reject(new ApiError(400, nameErr))
    const phoneErr = validatePhone(input?.phone)
    if (phoneErr) return Promise.reject(new ApiError(400, phoneErr))
    return request('put', '', {
      fullName: input.fullName.trim(),
      phone: input.phone?.trim() || null,
    })
  },

  changePassword: (input) => {
    const err = validateNewPassword(input?.newPassword)
    if (err) return Promise.reject(new ApiError(400, err))
    return request('put', '/password', {
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
    })
  },

  requestSetPasswordCode: () => request('post', '/password/request-code'),

  setPassword: (input) => {
    const err = validateNewPassword(input?.newPassword)
    if (err) return Promise.reject(new ApiError(400, err))
    return request('post', '/password', {
      code: String(input.code || '').trim(),
      newPassword: input.newPassword,
    })
  },

  getTwoFactorStatus: (signal) => request('get', '/2fa', undefined, { signal }),

  setupTotp: (password) => request('post', '/2fa/totp/setup', { password: password || null }),

  enableTotp: (code) => request('post', '/2fa/totp/enable', { code: String(code || '').trim() }),

  setupEmailTwoFactor: () => request('post', '/2fa/email/setup'),

  enableEmailTwoFactor: (code) => request('post', '/2fa/email/enable', { code: String(code || '').trim() }),

  requestDisableTwoFactorCode: () => request('post', '/2fa/disable/request-code'),

  disableTwoFactor: ({ password, code }) => request('post', '/2fa/disable', {
    password: password || null,
    code: String(code || '').trim(),
  }),

  getSessions: (signal) => request('get', '/sessions', undefined, { signal }),

  revokeSession: (sessionId) => request('delete', '/sessions/' + encodeURIComponent(sessionId)),

  getMyActivity: async ({ page = 1, pageSize = 15 } = {}, signal) => {
    const data = await request('get', '/activity', undefined, {
      params: { Page: page, PageSize: pageSize },
      signal,
    })
    const rawItems = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []
    return {
      items: rawItems.map(normalizeActivityEntry),
      totalCount: Number.isInteger(data?.totalCount) ? data.totalCount : rawItems.length,
      page: data?.page || page,
      pageSize: data?.pageSize || pageSize,
    }
  },
}
