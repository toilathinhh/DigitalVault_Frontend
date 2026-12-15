import { useEffect, useState } from 'react'
import { KeyRound, MailCheck, RotateCw, ShieldCheck } from 'lucide-react'
import { requestStepUpOtp, verifyStepUpOtp } from '../../callapi/beneficiaryApi'
import { translateApiError } from '../../utils/apiErrors'
import Alert from '../common/Alert'
import AvModal from '../common/AvModal'
import TextField from '../common/TextField'

const RESEND_COOLDOWN_SECONDS = 60
const MAX_OTP_ATTEMPTS = 5
const OTP_LENGTH = 6

function maskEmail(value) {
  const text = String(value || '').trim()
  if (!text || text.includes('*') || !text.includes('@')) return text
  const [local, domain] = text.split('@')
  if (!local || !domain) return text
  const prefix = local.slice(0, Math.min(2, local.length))
  return `${prefix}***@${domain}`
}

/** Hộp thoại xác thực danh tính bổ sung bằng OTP (mã 6 số, hiệu lực 5 phút, tối đa 5 lần thử, gửi lại sau 60 giây). */
export default function StepUpOtpModal({ show, onHide, channelHint = '', onVerified }) {
  const [challenge, setChallenge] = useState(null)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const [apiError, setApiError] = useState('')
  const [requesting, setRequesting] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [failedAttempts, setFailedAttempts] = useState(0)

  useEffect(() => {
    if (!show || resendCooldown <= 0) return undefined
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [show, resendCooldown])

  const displayChannel = maskEmail(challenge?.channelHint || channelHint)
  const attemptsExhausted = failedAttempts >= MAX_OTP_ATTEMPTS

  const handleClose = () => {
    setChallenge(null)
    setCode('')
    setCodeError('')
    setApiError('')
    setResendCooldown(0)
    setFailedAttempts(0)
    onHide?.()
  }

  const handleRequestOtp = async () => {
    if (requesting || (challenge && resendCooldown > 0)) return
    setApiError('')
    setCodeError('')
    setRequesting(true)
    try {
      const res = await requestStepUpOtp()
      setChallenge(res)
      setCode('')
      setFailedAttempts(0)
      setResendCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (err) {
      setApiError(translateApiError(err))
    } finally {
      setRequesting(false)
    }
  }

  const handleVerify = async (event) => {
    event.preventDefault()
    if (!challenge?.challengeId || attemptsExhausted) return
    const cleanCode = code.trim()
    if (!cleanCode) {
      setCodeError('Vui lòng nhập mã xác thực 6 chữ số.')
      return
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      setCodeError('Mã xác thực phải gồm đúng 6 chữ số.')
      return
    }
    setCodeError('')
    setApiError('')
    setVerifying(true)
    try {
      const status = await verifyStepUpOtp({
        challengeId: challenge.challengeId,
        code: cleanCode,
        channelHint: displayChannel,
      })
      onVerified?.(status)
      handleClose()
    } catch (err) {
      const nextAttempts = failedAttempts + 1
      setFailedAttempts(nextAttempts)
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        setApiError('Bạn đã nhập sai quá 5 lần. Vui lòng chờ hết thời gian đếm ngược và gửi lại mã OTP mới.')
      } else {
        const remaining = MAX_OTP_ATTEMPTS - nextAttempts
        setApiError(`${translateApiError(err)} (Còn ${remaining} lần thử).`)
      }
    } finally {
      setVerifying(false)
    }
  }

  const resendDisabled = requesting || verifying || resendCooldown > 0
  const resendLabel = requesting
    ? 'Đang gửi lại...'
    : resendCooldown > 0
      ? `Gửi lại sau ${resendCooldown}s`
      : 'Gửi lại mã'

  return (
    <AvModal
      show={show}
      onHide={handleClose}
      title="Xác thực danh tính OTP"
      subtitle="Mã OTP 6 chữ số có hiệu lực 5 phút, tối đa 5 lần thử và cho phép gửi lại sau 60 giây."
      footer={
        challenge ? (
          <>
            <button type="button" className="av-ghost-btn is-sm" onClick={handleClose} disabled={verifying}>
              Hủy bỏ
            </button>
            <button
              type="button"
              className="av-ghost-btn is-sm"
              onClick={handleRequestOtp}
              disabled={resendDisabled}
            >
              <RotateCw size={15} aria-hidden="true" />
              <span>{resendLabel}</span>
            </button>
            <button
              type="submit"
              form="av-stepup-verify-form"
              className="av-btn is-sm"
              disabled={verifying || attemptsExhausted}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              <span>{verifying ? 'Đang xác nhận...' : 'Xác nhận OTP'}</span>
            </button>
          </>
        ) : (
          <>
            <button type="button" className="av-ghost-btn is-sm" onClick={handleClose} disabled={requesting}>
              Đóng
            </button>
            <button type="button" className="av-btn is-sm" onClick={handleRequestOtp} disabled={requesting}>
              <MailCheck size={16} aria-hidden="true" />
              <span>{requesting ? 'Đang gửi mã...' : 'Gửi mã xác thực OTP'}</span>
            </button>
          </>
        )
      }
    >
      {apiError && <Alert variant="error">{apiError}</Alert>}

      {!challenge ? (
        <div className="av-panel p-3">
          <div className="d-flex align-items-start gap-3">
            <span className="av-icon-tile flex-shrink-0">
              <KeyRound size={20} aria-hidden="true" />
            </span>
            <div>
              <div className="fw-semibold mb-1" style={{ color: 'var(--av-text)' }}>
                Yêu cầu xác thực bổ sung trước khi xem thông tin tài sản
              </div>
              <p className="mb-0" style={{ fontSize: 14, color: 'var(--av-text-soft)', lineHeight: 1.6 }}>
                Hệ thống sẽ gửi mã OTP 6 chữ số tới email đã xác minh{' '}
                {displayChannel ? <strong>({displayChannel})</strong> : ''}. Mã có hiệu lực trong 5 phút (tối đa 5 lần thử, gửi lại sau 60 giây).
              </p>
            </div>
          </div>
        </div>
      ) : (
        <form id="av-stepup-verify-form" onSubmit={handleVerify} noValidate>
          <Alert variant="success">
            Mã xác thực OTP 6 chữ số đã được gửi tới <strong>{displayChannel || 'email đã đăng ký'}</strong>.
          </Alert>
          <TextField
            label="Mã xác thực OTP (6 chữ số)"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Nhập mã 6 chữ số"
            maxLength={OTP_LENGTH}
            value={code}
            disabled={attemptsExhausted}
            onChange={(e) => {
              const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH)
              setCode(digitsOnly)
              if (codeError) setCodeError('')
              if (apiError) setApiError('')
            }}
            error={codeError}
            hint="Mã OTP có hiệu lực trong 5 phút, dùng một lần (tối đa 5 lần nhập sai). Kiểm tra hộp thư đến hoặc thư rác."
            autoFocus
          />
        </form>
      )}
    </AvModal>
  )
}
