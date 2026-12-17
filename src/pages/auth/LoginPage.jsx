import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Archive, ScrollText, ShieldCheck } from 'lucide-react'
import AuthLayout from '../../components/auth/AuthLayout'
import ForgotPasswordModal from '../../components/auth/ForgotPasswordModal'
import LoginForm from '../../components/auth/LoginForm'
import TwoFactorForm from '../../components/auth/TwoFactorForm'
import Alert from '../../components/common/Alert'
import LoadingScreen from '../../components/common/LoadingScreen'
import MockNotice from '../../components/common/MockNotice'
import { useAuth } from '../../hooks/useAuth'
import { homePathFor } from '../../utils/roleRoutes'
import { readPendingInvitation } from '../../utils/invitation'
import { getPortalPreference } from '../../utils/tokenStorage'
import { isAppMethod } from '../../utils/twoFactor'

const POINTS = [
  { icon: Archive, title: 'Lưu trữ có tổ chức', text: 'Gom danh sách tài sản số và hướng dẫn bàn giao vào một hồ sơ.' },
  { icon: ShieldCheck, title: 'Xác minh pháp lý', text: 'Bàn giao chỉ diễn ra sau khi người thẩm định duyệt hồ sơ.' },
  { icon: ScrollText, title: 'Nhật ký minh bạch', text: 'Mỗi thao tác quan trọng đều được ghi lại để đối chiếu.' },
]

/**
 * Trang đăng nhập. location.state:
 *  - from: trang cần đăng nhập trước đó (quay lại sau khi vào được)
 *  - notice: thông báo xanh (vd vừa đăng ký xong)
 *  - forgot: true → mở sẵn hộp "Lấy lại mật khẩu"
 *  - challenge: TwoFactorChallengeResponse (đăng nhập Google ở trang đăng ký cần 2FA) → mở sẵn bước nhập mã
 */
export default function LoginPage() {
  const { status, user } = useAuth()
  const location = useLocation()
  // Đang có lời mời chờ trả lời (mở link rồi phải đăng nhập / đăng ký) → đăng nhập xong quay lại trang lời mời.
  const from = location.state?.from ?? (readPendingInvitation() ? '/invitations' : undefined)
  const [notice, setNotice] = useState(location.state?.notice ?? '')
  const [challenge, setChallenge] = useState(() => ( // { value: TwoFactorChallengeResponse, email }
    location.state?.challenge ? { value: location.state.challenge, email: '' } : null
  ))
  const [forgotOpen, setForgotOpen] = useState(Boolean(location.state?.forgot))

  if (status === 'checking') return <LoadingScreen />
  if (status === 'authenticated') {
    return <Navigate to={homePathFor(user.roles, { from, preferredRole: getPortalPreference() })} replace />
  }

  return (
    <AuthLayout
      kicker="Đăng nhập"
      title="Chào mừng bạn quay lại."
      lead="Tiếp tục theo dõi và xử lý hồ sơ bàn giao di sản số của bạn."
      aside={(
        <ul className="av-auth-points">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="av-icon-tile"><Icon size={20} aria-hidden="true" /></span>
              <div>
                <strong>{title}</strong>
                <span>{text}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    >
      {challenge ? (
        <>
          <h2 className="av-auth-card-title">Nhập mã xác thực</h2>
          <p className="av-muted">
            {isAppMethod(challenge.value.method)
              ? 'Mở ứng dụng xác thực (Google Authenticator, Authy…) và nhập mã 6 chữ số.'
              : <>Chúng tôi vừa gửi mã gồm 6 chữ số tới {challenge.email ? <b>{challenge.email}</b> : 'email của bạn'}.</>}
          </p>
          <TwoFactorForm challenge={challenge.value} onBack={() => setChallenge(null)} />
        </>
      ) : (
        <>
          <h2 className="av-auth-card-title">Đăng nhập tài khoản</h2>
          {import.meta.env.VITE_USE_MOCK !== 'false' && <MockNotice>
            Đang chạy dữ liệu thử. Email: owner@example.com (có mã 2FA), executor@, verifier@, beneficiary@,
            admin@, multi@example.com · Mật khẩu: <b>Demo-password-2026-vault</b> · Mã xác thực: <b>123456</b>
          </MockNotice>}
          <Alert variant="success">{notice}</Alert>
          <LoginForm
            onChallenge={(value, email) => setChallenge({ value, email })}
            onForgot={() => setForgotOpen(true)}
          />
        </>
      )}
      <ForgotPasswordModal
        show={forgotOpen}
        onHide={() => setForgotOpen(false)}
        onDone={() => {
          setForgotOpen(false)
          setNotice('Đã đổi mật khẩu. Mời bạn đăng nhập bằng mật khẩu mới.')
        }}
      />
    </AuthLayout>
  )
}
