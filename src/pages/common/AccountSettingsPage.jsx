import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, History, KeyRound, Lock, Mail, MonitorSmartphone, ShieldCheck, User } from 'lucide-react'
import { accountApi } from '../../callapi/accountApi'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { roleLabel } from '../../utils/roleRoutes'
import { passwordChecks, validateConfirmPassword, validateFullName, validateNewPassword, validatePhone } from '../../utils/validators'
import Alert from '../../components/common/Alert'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import PersonalActivitySection from '../../components/account/PersonalActivitySection'
import SessionsSection from '../../components/account/SessionsSection'
import TwoFactorSection from '../../components/account/TwoFactorSection'

const TABS = [
  { id: 'profile', label: 'Hồ sơ & Mật khẩu', icon: User },
  { id: 'security', label: 'Xác thực hai lớp (2FA)', icon: ShieldCheck },
  { id: 'sessions', label: 'Phiên đăng nhập', icon: MonitorSmartphone },
  { id: 'activity', label: 'Nhật ký hoạt động', icon: History },
]

function initials(name) {
  const parts = (name || '?').trim().split(/\s+/)
  return (parts[parts.length - 1]?.[0] || '?').toUpperCase()
}

/**
 * Trang Tài khoản & Bảo mật dùng chung cho mọi vai trò (Owner, Executor, LegalVerifier, Beneficiary, Admin):
 * - Hồ sơ cá nhân & Đổi/thiết lập mật khẩu (PROFILE-01)
 * - Xác thực hai lớp TOTP (có mã QR) / Email OTP + mã khôi phục 1 lần (AUTH-05)
 * - Quản lý & thu hồi phiên đăng nhập (PROFILE-02)
 * - Nhật ký hoạt động cá nhân (AUDIT-01)
 */
export default function AccountSettingsPage() {
  const { user, updateProfile, replaceSession } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const activeTab = TABS.some((t) => t.id === requestedTab) ? requestedTab : 'profile'

  const [profile, setProfile] = useState(null)
  const [twoFactor, setTwoFactor] = useState(null)
  const [sessionCount, setSessionCount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // Form hồ sơ cá nhân
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')

  // Form đổi / thiết lập mật khẩu
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [setupCodeSent, setSetupCodeSent] = useState(false)
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordNotice, setPasswordNotice] = useState('')

  const setTab = (tabId) => {
    setSearchParams(tabId === 'profile' ? {} : { tab: tabId }, { replace: true })
  }

  const [reloadKey, setReloadKey] = useState(0)

  const refreshAccountData = useCallback(() => {
    setLoading(true)
    setLoadError('')
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    Promise.all([
      accountApi.getProfile(controller.signal),
      accountApi.getTwoFactorStatus(controller.signal).catch(() => null),
    ])
      .then(([me, tf]) => {
        if (!active) return
        setProfile(me)
        setTwoFactor(tf)
        setFullName(me?.fullName || '')
        setPhone(me?.phone || '')
        setLoadError('')
      })
      .catch((err) => {
        if (!active || err?.code === 'ERR_CANCELED') return
        setLoadError(translateApiError(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [reloadKey])

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setProfileNotice('')
    const nameErr = validateFullName(fullName)
    if (nameErr) {
      setProfileError(nameErr)
      return
    }
    const phoneErr = validatePhone(phone)
    if (phoneErr) {
      setProfileError(phoneErr)
      return
    }
    setProfileSaving(true)
    setProfileError('')
    try {
      const updated = await accountApi.updateProfile({ fullName, phone })
      setProfile(updated)
      setFullName(updated?.fullName || '')
      setPhone(updated?.phone || '')
      updateProfile(updated)
      setProfileNotice('Đã cập nhật thông tin hồ sơ cá nhân.')
    } catch (err) {
      setProfileError(translateApiError(err))
    } finally {
      setProfileSaving(false)
    }
  }

  const handleRequestSetPasswordCode = async () => {
    setPasswordBusy(true)
    setPasswordError('')
    setPasswordNotice('')
    try {
      await accountApi.requestSetPasswordCode()
      setSetupCodeSent(true)
      setPasswordNotice('Đã gửi mã xác thực thiết lập mật khẩu tới email của bạn.')
    } catch (err) {
      setPasswordError(translateApiError(err))
    } finally {
      setPasswordBusy(false)
    }
  }

  const handleSubmitPassword = async (e) => {
    e.preventDefault()
    setPasswordNotice('')
    const hasPassword = profile?.hasPassword !== false
    if (hasPassword && !currentPassword) {
      setPasswordError('Vui lòng nhập mật khẩu hiện tại.')
      return
    }
    if (!hasPassword && !setupCode.trim()) {
      setPasswordError('Vui lòng nhập mã xác thực đã gửi về email.')
      return
    }
    const pwdErr = validateNewPassword(newPassword)
    if (pwdErr) {
      setPasswordError(pwdErr)
      return
    }
    const confirmErr = validateConfirmPassword(newPassword, confirmPassword)
    if (confirmErr) {
      setPasswordError(confirmErr)
      return
    }

    setPasswordBusy(true)
    setPasswordError('')
    try {
      const tokens = hasPassword
        ? await accountApi.changePassword({ currentPassword, newPassword })
        : await accountApi.setPassword({ code: setupCode, newPassword })
      if (tokens?.accessToken) await replaceSession(tokens)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSetupCode('')
      setSetupCodeSent(false)
      setPasswordNotice(
        hasPassword
          ? 'Đổi mật khẩu thành công. Các phiên đăng nhập trên thiết bị khác đã được thu hồi.'
          : 'Thiết lập mật khẩu thành công. Bạn có thể đăng nhập bằng email và mật khẩu từ lần sau.',
      )
      refreshAccountData()
    } catch (err) {
      setPasswordError(translateApiError(err))
    } finally {
      setPasswordBusy(false)
    }
  }

  const displayRoles = profile?.roles?.length ? profile.roles : user?.roles || []
  const twoFactorEnabled = Boolean(twoFactor?.enabled ?? profile?.twoFactorEnabled)
  const checks = passwordChecks(newPassword)

  return (
    <div>
      <PageHeader
        title="Tài khoản & Bảo mật"
        subtitle="Quản lý thông tin hồ sơ cá nhân, mật khẩu, xác thực hai lớp, phiên đăng nhập và nhật ký hoạt động của bạn."
      />

      <div className="av-toolbar">
        <div className="av-filter-tabs" role="tablist" aria-label="Danh mục quản lý tài khoản">
          {TABS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`av-filter-tab ${isActive ? 'is-active' : ''}`.trim()}
                onClick={() => setTab(id)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
                {id === 'sessions' && typeof sessionCount === 'number' && (
                  <span className="av-tab-count">{sessionCount}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {loadError && (
        <div className="mb-3">
          <Alert variant="error">{loadError}</Alert>
        </div>
      )}

      {activeTab === 'profile' && (
        <div className="av-account-grid">
          <section className="av-panel" aria-label="Thông tin hồ sơ cá nhân">
            <div className="av-account-identity">
              <span className="av-account-avatar" aria-hidden="true">
                {initials(profile?.fullName || user?.fullName)}
              </span>
              <div className="av-account-identity-meta">
                <h2 className="av-card-title mb-1">{profile?.fullName || user?.fullName || 'Tài khoản của bạn'}</h2>
                <div className="av-muted fs-14 mb-2">{profile?.email || user?.email}</div>
                <div className="d-flex gap-2 flex-wrap">
                  {displayRoles.map((r) => (
                    <StatusBadge key={r} tone="dark" label={roleLabel(r)} dot={false} />
                  ))}
                  <StatusBadge
                    tone={twoFactorEnabled ? 'success' : 'warning'}
                    label={twoFactorEnabled ? 'Đã bật 2FA' : 'Chưa bật 2FA'}
                  />
                  {profile?.googleLinked && <StatusBadge tone="info" label="Đã liên kết Google" />}
                </div>
              </div>
            </div>

            {profileNotice && <Alert variant="success">{profileNotice}</Alert>}
            {profileError && <Alert variant="error">{profileError}</Alert>}

            {loading && !profile ? (
              <div className="av-skeleton px-0" aria-busy="true" aria-label="Đang tải hồ sơ">
                <div className="av-skeleton-line" style={{ width: '55%' }} />
                <div className="av-skeleton-line" />
                <div className="av-skeleton-line" />
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} noValidate>
                <div className="av-field">
                  <label className="av-label" htmlFor="account-email">Email đăng nhập</label>
                  <input
                    id="account-email"
                    type="email"
                    className="av-input"
                    value={profile?.email || user?.email || ''}
                    disabled
                    readOnly
                  />
                  <p className="av-hint mb-0">Email và vai trò được quản lý bởi hệ thống, không thể tự thay đổi.</p>
                </div>

                <div className="av-field">
                  <label className="av-label" htmlFor="account-fullname">
                    Họ và tên <span className="av-required">*</span>
                  </label>
                  <input
                    id="account-fullname"
                    type="text"
                    maxLength={100}
                    className="av-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nhập họ và tên hiển thị"
                  />
                </div>

                <div className="av-field">
                  <label className="av-label" htmlFor="account-phone">
                    Số điện thoại <span className="av-optional">(tùy chọn)</span>
                  </label>
                  <input
                    id="account-phone"
                    type="tel"
                    maxLength={20}
                    className="av-input"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ví dụ: 0901 234 567"
                  />
                </div>

                <button type="submit" className="av-btn is-sm" disabled={profileSaving}>
                  {profileSaving ? 'Đang lưu…' : 'Lưu thông tin hồ sơ'}
                </button>
              </form>
            )}
          </section>

          <section className="av-panel" aria-label="Đổi mật khẩu">
            <div className="d-flex align-items-center gap-2 mb-1">
              <Lock size={18} aria-hidden="true" />
              <h2 className="av-card-title mb-0">
                {profile?.hasPassword === false ? 'Thiết lập mật khẩu đăng nhập' : 'Đổi mật khẩu'}
              </h2>
            </div>
            <p className="av-muted fs-14 mb-3">
              {profile?.hasPassword === false
                ? 'Tài khoản này chưa có mật khẩu riêng. Yêu cầu mã xác thực gửi về email để thiết lập mật khẩu.'
                : 'Sau khi đổi mật khẩu thành công, các phiên đăng nhập trên thiết bị khác sẽ tự động bị thu hồi.'}
            </p>

            {passwordNotice && <Alert variant="success">{passwordNotice}</Alert>}
            {passwordError && <Alert variant="error">{passwordError}</Alert>}

            <form onSubmit={handleSubmitPassword} noValidate>
              {profile?.hasPassword === false ? (
                <>
                  <div className="mb-3">
                    <button
                      type="button"
                      className="av-ghost-btn is-sm"
                      disabled={passwordBusy}
                      onClick={handleRequestSetPasswordCode}
                    >
                      <Mail size={15} aria-hidden="true" />
                      <span>{setupCodeSent ? 'Gửi lại mã xác thực' : 'Gửi mã xác thực qua email'}</span>
                    </button>
                  </div>
                  <div className="av-field">
                    <label className="av-label" htmlFor="account-set-pwd-code">
                      Mã xác thực từ email <span className="av-required">*</span>
                    </label>
                    <input
                      id="account-set-pwd-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      className="av-input"
                      value={setupCode}
                      onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Nhập mã 6 chữ số"
                    />
                  </div>
                </>
              ) : (
                <div className="av-field">
                  <label className="av-label" htmlFor="account-current-password">
                    Mật khẩu hiện tại <span className="av-required">*</span>
                  </label>
                  <input
                    id="account-current-password"
                    type="password"
                    autoComplete="current-password"
                    className="av-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập mật khẩu hiện tại"
                  />
                </div>
              )}

              <div className="av-field">
                <label className="av-label" htmlFor="account-new-password">
                  Mật khẩu mới <span className="av-required">*</span>
                </label>
                <input
                  id="account-new-password"
                  type="password"
                  autoComplete="new-password"
                  className="av-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 12 ký tự, có chữ và số"
                />
              </div>

              <ul className="av-rules" aria-label="Tiêu chuẩn mật khẩu mới">
                {checks.map((item) => (
                  <li key={item.label} className={item.ok ? 'is-ok' : undefined}>
                    <Check size={14} aria-hidden="true" />
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>

              <div className="av-field">
                <label className="av-label" htmlFor="account-confirm-password">
                  Xác nhận mật khẩu mới <span className="av-required">*</span>
                </label>
                <input
                  id="account-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  className="av-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                />
              </div>

              <button type="submit" className="av-btn is-sm" disabled={passwordBusy}>
                <KeyRound size={15} aria-hidden="true" />
                <span>
                  {passwordBusy
                    ? 'Đang cập nhật…'
                    : profile?.hasPassword === false
                      ? 'Thiết lập mật khẩu'
                      : 'Cập nhật mật khẩu'}
                </span>
              </button>
            </form>
          </section>
        </div>
      )}

      {activeTab === 'security' && (
        <TwoFactorSection
          profile={profile}
          twoFactor={twoFactor}
          onUpdated={refreshAccountData}
        />
      )}

      {activeTab === 'sessions' && (
        <SessionsSection onCountChange={setSessionCount} />
      )}

      {activeTab === 'activity' && (
        <PersonalActivitySection />
      )}
    </div>
  )
}
