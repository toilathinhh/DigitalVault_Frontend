import { useState } from 'react'
import { Check, Copy, Download, KeyRound, Mail, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react'
import { accountApi } from '../../callapi/accountApi'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { saveBlob } from '../../utils/saveBlob'
import { normalizeTwoFactorCode } from '../../utils/validators'
import Alert from '../common/Alert'
import AvModal from '../common/AvModal'
import StatusBadge from '../common/StatusBadge'
import TotpQrBox from './TotpQrBox'

function methodLabel(method) {
  if (method === 'Totp') return 'Ứng dụng xác thực (TOTP)'
  if (method === 'Email') return 'Mã OTP qua Email'
  return 'Đang bật'
}

/**
 * Khu vực quản lý Xác thực hai lớp (2FA):
 * - Bật bằng Ứng dụng xác thực (TOTP + mã QR) hoặc Email OTP
 * - Hiển thị hộp thoại Mã khôi phục chỉ một lần duy nhất sau khi bật
 * - Tắt xác thực hai lớp bằng mã 6 số hoặc mã khôi phục
 */
export default function TwoFactorSection({ profile, twoFactor, onUpdated }) {
  const { replaceSession } = useAuth()
  const enabled = Boolean(twoFactor?.enabled ?? profile?.twoFactorEnabled)
  const method = twoFactor?.method ?? profile?.twoFactorMethod ?? null
  const recoveryRemaining = twoFactor?.recoveryCodesRemaining

  const [mode, setMode] = useState(null) // 'totp' | 'email' | 'disable' | null
  const [password, setPassword] = useState('')
  const [setupData, setSetupData] = useState(null) // { otpauthUri, manualKey } | { sent: true }
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState(null)
  const [copiedCodes, setCopiedCodes] = useState(false)

  const resetFlow = () => {
    setMode(null)
    setPassword('')
    setSetupData(null)
    setCode('')
    setError('')
  }

  const startTotpSetup = async (e) => {
    e.preventDefault()
    if (profile?.hasPassword && !password) {
      setError('Vui lòng nhập mật khẩu hiện tại để tạo mã thiết lập ứng dụng xác thực.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const data = await accountApi.setupTotp(password)
      setSetupData(data)
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const startEmailSetup = async () => {
    setMode('email')
    setError('')
    setNotice('')
    setCode('')
    setSetupData(null)
    setBusy(true)
    try {
      await accountApi.setupEmailTwoFactor()
      setSetupData({ sent: true })
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const sendDisableEmailCode = async () => {
    setBusy(true)
    setError('')
    try {
      await accountApi.requestDisableTwoFactorCode()
      setSetupData({ sent: true })
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmEnable = async (e) => {
    e.preventDefault()
    const clean = code.trim()
    if (!clean) {
      setError('Vui lòng nhập mã xác thực 6 chữ số.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = mode === 'totp'
        ? await accountApi.enableTotp(clean)
        : await accountApi.enableEmailTwoFactor(clean)
      if (result?.tokens) await replaceSession(result.tokens)
      const codes = Array.isArray(result?.recoveryCodes) && result.recoveryCodes.length > 0
        ? result.recoveryCodes
        : null
      resetFlow()
      setRecoveryCodes(codes)
      setNotice('Đã bật xác thực hai lớp thành công. Các phiên đăng nhập cũ đã được làm mới.')
      await onUpdated?.()
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmDisable = async (e) => {
    e.preventDefault()
    if (profile?.hasPassword && !password) {
      setError('Vui lòng nhập mật khẩu hiện tại để xác nhận tắt bảo mật hai lớp.')
      return
    }
    const clean = code.trim()
    if (!clean) {
      setError('Vui lòng nhập mã xác thực 6 chữ số hoặc mã khôi phục còn hiệu lực.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const tokens = await accountApi.disableTwoFactor({ password, code: clean })
      if (tokens?.accessToken) await replaceSession(tokens)
      resetFlow()
      setNotice('Đã tắt xác thực hai lớp cho tài khoản của bạn.')
      await onUpdated?.()
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleCopyRecoveryCodes = async () => {
    if (!recoveryCodes?.length) return
    try {
      await navigator.clipboard?.writeText(recoveryCodes.join('\n'))
      setCopiedCodes(true)
      window.setTimeout(() => setCopiedCodes(false), 2000)
    } catch {
      // Bỏ qua nếu clipboard không khả dụng.
    }
  }

  const handleDownloadRecoveryCodes = () => {
    if (!recoveryCodes?.length) return
    const text = [
      'AeternaVault - Mã khôi phục xác thực hai lớp',
      `Tài khoản: ${profile?.email || ''}`,
      'Lưu giữ ở nơi an toàn. Mỗi mã chỉ sử dụng được một lần duy nhất.',
      '',
      ...recoveryCodes,
      '',
    ].join('\n')
    saveBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'aeternavault-recovery-codes.txt')
  }

  return (
    <section className="av-panel" aria-label="Xác thực hai lớp">
      <div className="av-section-header-row">
        <div>
          <h2 className="av-card-title mb-1">Xác thực hai lớp (2FA)</h2>
          <p className="av-muted fs-14 mb-0">
            Tăng cường bảo vệ tài khoản bằng mã xác thực dùng một lần mỗi khi đăng nhập trên thiết bị mới.
          </p>
        </div>
        <StatusBadge
          tone={enabled ? 'success' : 'warning'}
          label={enabled ? `Đã bật · ${methodLabel(method)}` : 'Chưa bật'}
        />
      </div>

      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="av-2fa-summary">
        <div className="av-2fa-summary-item">
          <span className="av-muted fs-13">Phương thức hiện tại</span>
          <strong>{enabled ? methodLabel(method) : 'Chưa kích hoạt'}</strong>
        </div>
        <div className="av-2fa-summary-item">
          <span className="av-muted fs-13">Mã khôi phục còn lại</span>
          <strong>
            {enabled
              ? (typeof recoveryRemaining === 'number' ? `${recoveryRemaining} mã khả dụng` : 'Đã cấp khi kích hoạt')
              : 'Sẽ cấp ngay sau khi bật'}
          </strong>
        </div>
      </div>

      {!enabled && !mode && (
        <div className="av-2fa-methods">
          <div className="av-2fa-method-card">
            <div className="av-2fa-method-icon">
              <Smartphone size={22} aria-hidden="true" />
            </div>
            <div className="av-2fa-method-body">
              <h3>Ứng dụng xác thực (TOTP)</h3>
              <p className="av-muted fs-14">
                Quét mã QR bằng Google Authenticator hoặc Authy. Khuyên dùng vì hoạt động ngay cả khi không có email.
              </p>
              <button
                type="button"
                className="av-btn is-sm"
                onClick={() => {
                  setMode('totp')
                  setError('')
                  setNotice('')
                  setSetupData(null)
                  setCode('')
                  setPassword('')
                }}
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Thiết lập ứng dụng xác thực</span>
              </button>
            </div>
          </div>

          <div className="av-2fa-method-card">
            <div className="av-2fa-method-icon">
              <Mail size={22} aria-hidden="true" />
            </div>
            <div className="av-2fa-method-body">
              <h3>Mã OTP qua Email</h3>
              <p className="av-muted fs-14">
                Nhận mã xác thực 6 chữ số gửi trực tiếp về địa chỉ email đăng nhập mỗi lần truy cập.
              </p>
              <button
                type="button"
                className="av-ghost-btn is-sm"
                disabled={busy}
                onClick={startEmailSetup}
              >
                <Mail size={16} aria-hidden="true" />
                <span>Bật bằng mã qua Email</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!enabled && mode === 'totp' && (
        <div className="av-2fa-flow-card">
          <div className="av-2fa-flow-head">
            <h3>Thiết lập ứng dụng xác thực (TOTP)</h3>
            <button type="button" className="av-link-btn fs-14" onClick={resetFlow} disabled={busy}>
              Hủy thiết lập
            </button>
          </div>

          {!setupData ? (
            <form onSubmit={startTotpSetup}>
              {profile?.hasPassword ? (
                <div className="av-field">
                  <label className="av-label" htmlFor="totp-current-password">
                    Xác nhận mật khẩu hiện tại <span className="av-required">*</span>
                  </label>
                  <input
                    id="totp-current-password"
                    type="password"
                    autoComplete="current-password"
                    className="av-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu hiện tại"
                  />
                </div>
              ) : (
                <p className="av-muted fs-14 mb-3">
                  Tài khoản của bạn đăng nhập bằng Google. Nhấn nút bên dưới để tạo mã QR thiết lập ứng dụng xác thực.
                </p>
              )}
              <button type="submit" className="av-btn is-sm" disabled={busy}>
                {busy ? 'Đang tạo mã QR…' : 'Tạo mã QR thiết lập'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmEnable}>
              <TotpQrBox otpauthUri={setupData.otpauthUri} manualKey={setupData.manualKey} />
              <div className="av-field mt-3">
                <label className="av-label" htmlFor="totp-verify-code">
                  Bước 2: Nhập mã 6 chữ số từ ứng dụng xác thực <span className="av-required">*</span>
                </label>
                <input
                  id="totp-verify-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  className="av-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Ví dụ: 123456"
                />
              </div>
              <div className="d-flex gap-2 flex-wrap">
                <button type="submit" className="av-btn is-sm" disabled={busy}>
                  {busy ? 'Đang kích hoạt…' : 'Xác nhận và bật 2FA'}
                </button>
                <button type="button" className="av-ghost-btn is-sm" onClick={resetFlow} disabled={busy}>
                  Quay lại
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {!enabled && mode === 'email' && (
        <div className="av-2fa-flow-card">
          <div className="av-2fa-flow-head">
            <h3>Kích hoạt xác thực hai lớp qua Email</h3>
            <button type="button" className="av-link-btn fs-14" onClick={resetFlow} disabled={busy}>
              Hủy thiết lập
            </button>
          </div>
          {setupData?.sent && (
            <p className="av-muted fs-14 mb-3" role="status">
              Hệ thống đã gửi mã xác thực 6 chữ số tới địa chỉ <strong>{profile?.email}</strong>. Vui lòng kiểm tra hộp thư và nhập mã bên dưới.
            </p>
          )}
          <form onSubmit={handleConfirmEnable}>
            <div className="av-field">
              <label className="av-label" htmlFor="email-2fa-code">
                Mã xác thực 6 chữ số <span className="av-required">*</span>
              </label>
              <input
                id="email-2fa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                className="av-input"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Nhập mã 6 chữ số"
              />
            </div>
            <div className="d-flex gap-2 flex-wrap">
              <button type="submit" className="av-btn is-sm" disabled={busy}>
                {busy ? 'Đang kích hoạt…' : 'Xác nhận và bật 2FA'}
              </button>
              <button type="button" className="av-ghost-btn is-sm" onClick={startEmailSetup} disabled={busy}>
                Gửi lại mã
              </button>
            </div>
          </form>
        </div>
      )}

      {enabled && mode !== 'disable' && (
        <div className="d-flex gap-2 flex-wrap">
          <button
            type="button"
            className="av-ghost-btn is-sm"
            onClick={() => {
              setMode('disable')
              setError('')
              setNotice('')
              setPassword('')
              setCode('')
              setSetupData(null)
            }}
          >
            <ShieldOff size={16} aria-hidden="true" />
            <span>Tắt xác thực hai lớp</span>
          </button>
        </div>
      )}

      {enabled && mode === 'disable' && (
        <div className="av-2fa-flow-card">
          <div className="av-2fa-flow-head">
            <h3>Xác nhận tắt xác thực hai lớp</h3>
            <button type="button" className="av-link-btn fs-14" onClick={resetFlow} disabled={busy}>
              Giữ nguyên bảo vệ
            </button>
          </div>
          <p className="av-muted fs-14 mb-3">
            Bạn có thể dùng mã xác thực 6 chữ số hiện hành hoặc một mã khôi phục còn hiệu lực.
          </p>
          <form onSubmit={handleConfirmDisable}>
            {profile?.hasPassword && (
              <div className="av-field">
                <label className="av-label" htmlFor="disable-2fa-password">
                  Mật khẩu hiện tại <span className="av-required">*</span>
                </label>
                <input
                  id="disable-2fa-password"
                  type="password"
                  autoComplete="current-password"
                  className="av-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu hiện tại"
                />
              </div>
            )}

            {method === 'Email' && (
              <div className="mb-3">
                <button
                  type="button"
                  className="av-ghost-btn is-sm"
                  disabled={busy}
                  onClick={sendDisableEmailCode}
                >
                  <Mail size={15} aria-hidden="true" />
                  <span>Gửi mã xác nhận qua email</span>
                </button>
                {setupData?.sent && (
                  <p className="av-hint mb-0" role="status">
                    Đã gửi mã xác nhận tắt 2FA tới email của bạn.
                  </p>
                )}
              </div>
            )}

            <div className="av-field">
              <label className="av-label" htmlFor="disable-2fa-code">
                Mã xác thực hoặc mã khôi phục <span className="av-required">*</span>
              </label>
              <input
                id="disable-2fa-code"
                type="text"
                autoComplete="one-time-code"
                maxLength={32}
                className="av-input"
                value={code}
                onChange={(e) => setCode(normalizeTwoFactorCode(e.target.value))}
                placeholder="Mã 6 chữ số hoặc mã khôi phục"
              />
            </div>

            <div className="d-flex gap-2 flex-wrap">
              <button type="submit" className="av-btn is-danger is-sm" disabled={busy}>
                {busy ? 'Đang xử lý…' : 'Xác nhận tắt 2FA'}
              </button>
              <button type="button" className="av-ghost-btn is-sm" onClick={resetFlow} disabled={busy}>
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <AvModal
        show={Boolean(recoveryCodes)}
        onHide={() => setRecoveryCodes(null)}
        title="Mã khôi phục — chỉ hiển thị một lần duy nhất"
        footer={(
          <div className="d-flex gap-2 flex-wrap justify-content-end w-100">
            <button type="button" className="av-ghost-btn is-sm" onClick={handleCopyRecoveryCodes}>
              {copiedCodes ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              <span>{copiedCodes ? 'Đã sao chép' : 'Sao chép tất cả'}</span>
            </button>
            <button type="button" className="av-ghost-btn is-sm" onClick={handleDownloadRecoveryCodes}>
              <Download size={15} aria-hidden="true" />
              <span>Tải tệp .txt</span>
            </button>
            <button type="button" className="av-btn is-sm" onClick={() => setRecoveryCodes(null)}>
              <KeyRound size={15} aria-hidden="true" />
              <span>Tôi đã lưu an toàn</span>
            </button>
          </div>
        )}
      >
        <p className="mb-3">
          Hãy lưu các mã khôi phục dưới đây ở nơi an toàn. Mỗi mã chỉ dùng được <strong>một lần</strong> khi bạn mất quyền truy cập ứng dụng xác thực hoặc email. Sau khi đóng cửa sổ này, hệ thống sẽ không hiển thị lại.
        </p>
        <div className="av-recovery-grid">
          {(recoveryCodes || []).map((item) => (
            <code key={item} className="av-recovery-chip">{item}</code>
          ))}
        </div>
      </AvModal>
    </section>
  )
}
