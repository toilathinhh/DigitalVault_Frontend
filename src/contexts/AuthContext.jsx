import { useCallback, useEffect, useMemo, useState } from 'react'
import * as authApi from '../callapi/authApi'
import { SESSION_EXPIRED_EVENT, refreshAccessToken } from '../callapi/axiosClient'
import { sortRoles } from '../utils/roleRoutes'
import {
  clearPortalPreference, clearSession, getAccessToken, getRefreshToken, getSession, saveTokens,
} from '../utils/tokenStorage'
import { AuthContext } from './authContextInstance'

/**
 * status: 'checking' (đang khôi phục phiên sau F5) | 'authenticated' | 'anonymous'
 * user: { userId, fullName, email, roles } — lấy từ TokenResponse.user (lúc đăng nhập) hoặc GET /me (sau F5)
 */
function toUser(dto, fallbackRoles = []) {
  return {
    userId: dto.id ?? dto.userId ?? null,
    fullName: dto.fullName ?? '',
    email: dto.email ?? '',
    roles: sortRoles(dto.roles?.length ? dto.roles : fallbackRoles),
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (getSession() ? 'checking' : 'anonymous'))
  // Vì sao phiên kết thúc: 'logout' (người dùng chủ động) → không ghi nhớ trang cũ để quay lại.
  const [endReason, setEndReason] = useState(null)

  // F5: còn token → gọi GET /me để khôi phục người dùng.
  useEffect(() => {
    if (status !== 'checking') return undefined
    let cancelled = false
    authApi
      .getMe()
      .then((me) => {
        if (cancelled) return
        const restored = toUser(me, getSession()?.roles)
        if (restored.roles.length === 0) throw new Error('no-role')
        setUser(restored)
        setStatus('authenticated')
      })
      .catch(() => {
        if (cancelled) return
        clearSession()
        setUser(null)
        setStatus('anonymous')
      })
    return () => {
      cancelled = true
    }
  }, [status])

  // axiosClient báo refresh thất bại → về trạng thái chưa đăng nhập.
  useEffect(() => {
    const onExpired = () => {
      setUser(null)
      setStatus('anonymous')
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  const completeLogin = useCallback(async (tokens) => {
    const session = saveTokens(tokens)
    // TokenResponse đã kèm user → không cần gọi thêm /me; BE cũ không có thì mới gọi.
    const nextUser = tokens.user ? toUser(tokens.user) : toUser(await authApi.getMe(), session.roles)
    if (nextUser.roles.length === 0) {
      // Không có vai trò FE biết → không có cổng nào để vào; huỷ phiên vừa tạo thay vì kẹt vòng chuyển trang.
      clearSession()
      authApi.logout(tokens.refreshToken, tokens.accessToken).catch(() => {})
      throw new Error('Tài khoản chưa được cấp vai trò nào. Vui lòng liên hệ quản trị viên.')
    }
    setUser(nextUser)
    setStatus('authenticated')
    setEndReason(null)
    return nextUser
  }, [])

  /** Trả về { user } nếu vào thẳng, hoặc { challenge } nếu cần 2FA. */
  const login = useCallback(
    async (email, password) => {
      const result = await authApi.login(email.trim(), password)
      if (result.challenge) return { challenge: result.challenge }
      return { user: await completeLogin(result.tokens) }
    },
    [completeLogin],
  )

  /** Đăng nhập bằng idToken của Google. Trả về { user } hoặc { challenge } (cần 2FA) như login. */
  const loginWithGoogle = useCallback(
    async (idToken) => {
      const result = await authApi.googleLogin(idToken)
      if (result.challenge) return { challenge: result.challenge }
      return { user: await completeLogin(result.tokens) }
    },
    [completeLogin],
  )

  const verifyTwoFactor = useCallback(
    async (challengeId, code) => {
      const tokens = await authApi.verifyTwoFactor(challengeId, code.trim())
      return completeLogin(tokens)
    },
    [completeLogin],
  )

  /**
   * Nạp lại vai trò khi vừa đổi (ví dụ sau khi đồng ý lời mời làm người thi hành). BE không trả token mới ở lệnh đồng ý
   * nên phải POST /auth/refresh trước, rồi GET /me. Refresh lỗi thì vẫn lấy hồ sơ bằng token hiện có.
   */
  const refreshUser = useCallback(async () => {
    await refreshAccessToken().catch(() => {})
    const me = await authApi.getMe()
    setUser((current) => (current ? toUser(me, current.roles) : current))
  }, [])

  /**
   * Xóa phiên phía FE ngay rồi báo BE thu hồi token ở nền.
   * ProtectedRoute thấy endReason = 'logout' sẽ về trang chủ mà không ghi nhớ trang cũ.
   */
  const logout = useCallback(() => {
    const refreshToken = getRefreshToken()
    const accessToken = getAccessToken()
    clearSession()
    clearPortalPreference()
    setUser(null)
    setEndReason('logout')
    setStatus('anonymous')
    if (refreshToken) {
      // Đăng xuất phía FE vẫn hoàn tất dù BE lỗi.
      authApi.logout(refreshToken, accessToken).catch(() => {})
    }
  }, [])

  const value = useMemo(
    () => ({
      user, status, endReason, isAuthenticated: status === 'authenticated', login, loginWithGoogle, verifyTwoFactor, logout,
      replaceSession: completeLogin, refreshUser,
      updateProfile: profile => setUser(current => current ? { ...current, fullName: profile.fullName } : current),
    }),
    [user, status, endReason, login, loginWithGoogle, verifyTwoFactor, logout, completeLogin, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
