import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { MailOpen } from 'lucide-react'
import * as invitationApi from '../../callapi/invitationApi'
import Alert from '../../components/common/Alert'
import LoadingScreen from '../../components/common/LoadingScreen'
import Logo from '../../components/common/Logo'
import StatusBadge from '../../components/common/StatusBadge'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { clearPendingInvitation, invitationStatusMeta, readPendingInvitation, savePendingInvitation } from '../../utils/invitation'
import { homePathFor } from '../../utils/roleRoutes'
import '../../styles/executor.css'

function InvitationCard({ invitation, busy, onAccept, onDecline }) {
  return (
    <article className="av-panel mb-3" aria-label={`Lời mời từ ${invitation.ownerName}`}>
      <div className="d-flex justify-content-between gap-2 flex-wrap">
        <h2 className="ex-panel-title mb-1">Làm người thi hành cho kho “{invitation.vaultName}”</h2>
        <StatusBadge {...invitationStatusMeta(invitation.status)} />
      </div>
      <p className="mb-1">Người mời: <strong>{invitation.ownerName}</strong></p>
      <p className="av-muted fs-14">Hết hạn: {formatDateTime(invitation.expiresAt)}</p>
      {invitation.status === 'Pending' && onAccept && (
        <div className="ex-action-bar">
          <button type="button" className="av-btn is-sm" disabled={busy} onClick={() => onAccept(invitation)}>Đồng ý</button>
          <button type="button" className="av-ghost-btn is-sm" disabled={busy} onClick={() => onDecline(invitation)}>Từ chối</button>
        </div>
      )}
    </article>
  )
}

/**
 * /invitations?token=… — chỉ để mở lời mời từ link trong email. Chưa đăng nhập thì nhớ token để đăng nhập / đăng ký xong quay lại đây.
 * Xem lời mời đã nhận trong app: trang Người thi hành của Chủ sở hữu, mục "Đã nhận".
 */
export default function InvitationsPage() {
  const { status: authStatus, user, logout, refreshUser } = useAuth()
  const [params] = useSearchParams()
  const [token] = useState(() => params.get('token') || readPendingInvitation())
  const [linked, setLinked] = useState(null) // lời mời tra theo token
  const [linkError, setLinkError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null) // { text, executor }
  const [wrongAccount, setWrongAccount] = useState(false)
  const [busy, setBusy] = useState(false)
  const signedIn = authStatus === 'authenticated'

  useEffect(() => {
    if (!token) return undefined
    savePendingInvitation(token)
    let cancelled = false
    invitationApi.lookupInvitation(token)
      .then((res) => {
        if (cancelled) return
        setLinked(res)
        if (res.status !== 'Pending') clearPendingInvitation()
      })
      .catch((err) => {
        if (cancelled) return
        if (err.status === 404) clearPendingInvitation()
        setLinkError(err.status === 404 ? 'Đường dẫn lời mời không đúng. Vui lòng mở lại link trong email.' : translateApiError(err))
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const respond = async (invitation, accept) => {
    setBusy(true)
    setError('')
    setWrongAccount(false)
    try {
      if (accept) {
        await invitationApi.acceptInvitation(invitation.id)
        // BE cấp thêm vai trò Executor ngay, token cũ dùng tiếp → nạp lại hồ sơ để hiện menu mới.
        await refreshUser()
        setNotice({ text: `Bạn đã là người thi hành của kho “${invitation.vaultName}”.`, executor: true })
      } else {
        await invitationApi.declineInvitation(invitation.id)
        setNotice({ text: 'Bạn đã từ chối lời mời.' })
      }
      clearPendingInvitation()
      setLinked((current) => (current?.id === invitation.id ? { ...current, status: accept ? 'Accepted' : 'Declined' } : current))
    } catch (err) {
      // BE trả 404 khi đăng nhập sai email so với lời mời.
      if (err.status === 404 && linked?.id === invitation.id) setWrongAccount(true)
      else setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  if (authStatus === 'checking') return <LoadingScreen />

  // Không mở từ link email → không có gì để hiện ở đây.
  if (!token) {
    if (!signedIn) return <Navigate to="/login" replace />
    return <Navigate to={user.roles.includes('Owner') ? '/owner/executor?tab=received' : homePathFor(user.roles)} replace />
  }

  return (
    <main className="ex-page container py-4" style={{ maxWidth: 760 }}>
      <Logo subtitle="Lời mời" />
      <h1 className="av-page-title mt-4"><MailOpen size={26} aria-hidden="true" /> Lời mời</h1>
      {signedIn && <p><Link className="av-link-btn" to={homePathFor(user.roles)}>Về trang chính</Link></p>}

      {notice && (
        <Alert variant="success">
          {notice.text} {notice.executor && <Link to="/executor">Vào cổng Người thi hành</Link>}
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}
      {linkError && <Alert>{linkError}</Alert>}

      {wrongAccount && (
        <Alert>
          Tài khoản đang đăng nhập không đúng email được mời ({linked?.maskedEmail}).{' '}
          <button type="button" className="av-link-btn" onClick={logout}>Đăng xuất để đổi tài khoản</button>
        </Alert>
      )}

      {token && !linked && !linkError && <p className="av-muted">Đang mở lời mời...</p>}
      {linked && (
        <>
          <InvitationCard
            invitation={linked}
            busy={busy}
            onAccept={signedIn ? (i) => respond(i, true) : null}
            onDecline={(i) => respond(i, false)}
          />
          {linked.status !== 'Pending' && !notice && <p className="av-muted">Lời mời này không còn hiệu lực.</p>}
          {linked.status === 'Pending' && !signedIn && (
            <div className="av-panel">
              <p>Hãy đăng nhập (hoặc đăng ký) bằng đúng email <strong>{linked.maskedEmail}</strong> để trả lời. Đăng nhập xong bạn sẽ được đưa lại trang này.</p>
              <div className="ex-action-bar">
                <Link className="av-btn is-sm" to="/login" state={{ from: '/invitations' }}>Đăng nhập</Link>
                <Link className="av-ghost-btn is-sm" to="/register">Đăng ký</Link>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}
