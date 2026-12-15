import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../../components/auth/AuthLayout'
import GoogleButton from '../../components/auth/GoogleButton'
import RegisterForm from '../../components/auth/RegisterForm'
import LoadingScreen from '../../components/common/LoadingScreen'
import { useAuth } from '../../hooks/useAuth'
import { readPendingInvitation } from '../../utils/invitation'
import { homePathFor } from '../../utils/roleRoutes'
import { getPortalPreference } from '../../utils/tokenStorage'

const STEPS = ['Nhập thông tin', 'Xác nhận email']

/**
 * Trang đăng ký. Xác nhận email xong → sang trang đăng nhập kèm thông báo.
 * location.state.verifyEmail: mở thẳng bước nhập mã cho email đó (vd đăng nhập báo email chưa xác nhận).
 */
export default function RegisterPage() {
  const { status, user } = useAuth()
  const navigate = useNavigate()
  const verifyEmail = useLocation().state?.verifyEmail ?? ''
  const [step, setStep] = useState(verifyEmail ? 2 : 1)

  if (status === 'checking') return <LoadingScreen />
  if (status === 'authenticated') {
    // Đang có lời mời chờ trả lời (vd đăng ký bằng Google xong là vào luôn) → về trang lời mời, giống LoginPage.
    const from = readPendingInvitation() ? '/invitations' : undefined
    return <Navigate to={homePathFor(user.roles, { from, preferredRole: getPortalPreference() })} replace />
  }

  return (
    <AuthLayout
      kicker="Đăng ký"
      title="Tạo tài khoản AeternaVault."
      lead="Chỉ mất khoảng một phút. Chúng tôi sẽ gửi mã xác nhận tới email của bạn."
      aside={(
        <ol className="av-auth-steps" aria-label="Các bước đăng ký">
          {STEPS.map((label, i) => (
            <li key={label} className={step === i + 1 ? 'is-active' : ''} aria-current={step === i + 1 ? 'step' : undefined}>
              <span aria-hidden="true">{i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      )}
    >
      <h2 className="av-auth-card-title">{step === 1 ? 'Thông tin đăng ký' : 'Xác nhận email'}</h2>
      <RegisterForm
        verifyEmail={verifyEmail}
        onStepChange={setStep}
        onRegistered={(created) => navigate('/login', {
          state: { notice: `Đã xác nhận email ${created.email}. Mời bạn đăng nhập.` },
        })}
      />
      {step === 1 && (
        // Google cần 2FA → sang trang đăng nhập để nhập mã.
        <GoogleButton text="signup_with" onChallenge={(challenge) => navigate('/login', { state: { challenge } })} />
      )}
      {step === 1 && (
        <p className="text-center av-muted mt-4 mb-0">
          Đã có tài khoản? <Link className="av-link-btn" to="/login">Đăng nhập</Link>
        </p>
      )}
    </AuthLayout>
  )
}
