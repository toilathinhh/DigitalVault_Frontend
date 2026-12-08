import { useState } from 'react'
import { Lock, Mail } from 'lucide-react'
import * as authApi from '../../callapi/authApi'
import { translateApiError, translateFieldErrors } from '../../utils/apiErrors'
import {
  collectErrors, validateConfirmPassword, validateEmail, validateNewPassword, validateOtp,
} from '../../utils/validators'
import Alert from '../common/Alert'
import AvModal from '../common/AvModal'
import TextField from '../common/TextField'
import PasswordRules from './PasswordRules'

const STEPS = {
  1: { label: 'Nhập email', sub: 'Nhập email bạn dùng để đăng nhập, chúng tôi sẽ gửi mã xác nhận.' },
  2: { label: 'Đặt mật khẩu mới', sub: 'Nhập mã vừa gửi tới email và mật khẩu mới.' },
}
const EMPTY_FORM = { code: '', newPassword: '', confirmPassword: '' }

/**
 * 2 bước theo BE /api/v1: POST /auth/password/forgot { email } → POST /auth/password/reset { email, code, newPassword }.
 * "Tôi đã có mã": tài khoản do quản trị viên tạo nhận sẵn mã trong email chào mừng → đặt mật khẩu lần đầu
 * bằng thẳng bước 2, KHÔNG xin mã mới (xin mã mới làm mã cũ mất tác dụng).
 */
export default function ForgotPasswordModal({ show, onHide, onDone }) {
  const [step, setStep] = useState(1)
  const [hasCode, setHasCode] = useState(false)
  const [email, setEmail] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const close = () => {
    setStep(1)
    setHasCode(false)
    setEmail('')
    setForm(EMPTY_FORM)
    setErrors({})
    setServerError('')
    setInfo('')
    onHide?.()
  }

  const set = (field) => (e) => {
    const value = field === 'code' ? e.target.value.replace(/\D/g, '') : e.target.value
    setForm((f) => ({ ...f, [field]: value }))
    setErrors((er) => ({ ...er, [field]: '' }))
  }

  const sendEmail = async (e) => {
    e?.preventDefault()
    const msg = validateEmail(email)
    setErrors({ email: msg })
    if (msg) return
    setBusy(true)
    setServerError('')
    try {
      await authApi.forgotPassword(email.trim())
      setInfo('Nếu email tồn tại trong hệ thống, mã xác nhận đã được gửi.')
      setHasCode(false)
      setStep(2)
    } catch (err) {
      setServerError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const savePassword = async (e) => {
    e.preventDefault()
    const found = collectErrors({
      ...(hasCode ? { email: () => validateEmail(email) } : {}),
      code: () => validateOtp(form.code),
      newPassword: () => validateNewPassword(form.newPassword),
      confirmPassword: () => validateConfirmPassword(form.newPassword, form.confirmPassword),
    })
    setErrors(found)
    setServerError('')
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await authApi.resetPassword({ email: email.trim(), code: form.code.trim(), newPassword: form.newPassword })
      close()
      onDone?.()
    } catch (err) {
      const fieldErrors = translateFieldErrors(err)
      if (Object.keys(fieldErrors).length) setErrors(fieldErrors)
      setServerError(translateApiError(err))
      setBusy(false)
    }
  }

  return (
    <AvModal show={show} onHide={close} size="sm" title="Lấy lại mật khẩu" subtitle={hasCode ? 'Nhập email, mã trong thư và mật khẩu mới.' : STEPS[step].sub}>
      <div className="av-step-label">Bước {step}/2: {STEPS[step].label}</div>
      <div className="av-steps" aria-hidden="true">
        {[1, 2].map((s) => <span key={s} className={s <= step ? 'is-done' : ''} />)}
      </div>
      <Alert>{serverError}</Alert>
      <Alert variant="success">{info}</Alert>

      {step === 1 && (
        <form onSubmit={sendEmail} noValidate aria-label="Nhập email">
          <TextField label="Email" type="email" icon={Mail} placeholder="ten@email.com" value={email}
            error={errors.email} autoFocus onChange={(e) => { setEmail(e.target.value); setErrors({}) }} />
          <button type="submit" className="av-btn is-block" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi mã xác nhận'}</button>
          <p className="text-center av-muted mt-3 mb-0">
            Đã nhận mã qua email?{' '}
            <button type="button" className="av-link-btn" onClick={() => { setHasCode(true); setStep(2); setErrors({}); setServerError('') }}>Tôi đã có mã</button>
          </p>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={savePassword} noValidate aria-label="Đặt mật khẩu mới">
          {hasCode && (
            <TextField label="Email" type="email" icon={Mail} placeholder="ten@email.com" value={email}
              error={errors.email} onChange={(e) => { setEmail(e.target.value); setErrors((er) => ({ ...er, email: '' })) }} />
          )}
          <TextField label="Mã xác nhận" inputMode="numeric" autoComplete="one-time-code" maxLength={8}
            placeholder="------" inputClassName="is-otp" value={form.code} error={errors.code} autoFocus
            onChange={set('code')} />
          <TextField label="Mật khẩu mới" type="password" icon={Lock} autoComplete="new-password"
            value={form.newPassword} error={errors.newPassword} onChange={set('newPassword')} />
          <PasswordRules value={form.newPassword} />
          <TextField label="Nhập lại mật khẩu mới" type="password" icon={Lock} autoComplete="new-password"
            value={form.confirmPassword} error={errors.confirmPassword} onChange={set('confirmPassword')} />
          <button type="submit" className="av-btn is-block" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}</button>
          <p className="text-center av-muted mt-3 mb-0">
            Chưa nhận được mã?{' '}
            <button type="button" className="av-link-btn" onClick={() => sendEmail()} disabled={busy}>Gửi lại mã</button>
          </p>
        </form>
      )}
    </AvModal>
  )
}
