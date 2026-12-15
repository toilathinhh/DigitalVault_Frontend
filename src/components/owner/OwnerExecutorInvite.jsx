import { useEffect, useState } from 'react'
import { Mail } from 'lucide-react'
import * as invitationApi from '../../callapi/invitationApi'
import { translateApiError } from '../../utils/apiErrors'
import { invitationStatusMeta } from '../../utils/invitation'
import { dateLabel } from '../../utils/owner/rules'
import { validateEmail } from '../../utils/validators'

const COOLDOWN_MS = 60_000

/** Kho chưa có người thi hành: nhắc Chủ kho, mời qua email, gửi lại / thu hồi lời mời đang chờ. */
export default function OwnerExecutorInvite({ vaultId, pending, latest, disabled, onChanged }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooling, setCooling] = useState(false)

  useEffect(() => {
    if (!cooling) return undefined
    const timer = setTimeout(() => setCooling(false), COOLDOWN_MS)
    return () => clearTimeout(timer)
  }, [cooling])

  const run = async (action, message) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(message)
      onChanged()
      return true
    } catch (err) {
      setError(translateApiError(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const send = async (to) => {
    const invalid = validateEmail(to)
    if (invalid) {
      setError(invalid)
      return
    }
    if (await run(() => invitationApi.inviteExecutor(vaultId, to.trim()), 'Đã gửi lời mời.')) {
      setEmail('')
      setCooling(true)
    }
  }

  const ended = !pending && latest && ['Declined', 'Expired'].includes(latest.status)

  return (
    <div className="own-note mt-3">
      {notice && <p role="status" className="own-success">{notice}</p>}
      {error && <p role="alert" className="own-error">{error}</p>}
      {pending ? (
        <>
          <p><Mail size={16} aria-hidden="true" /> Đang chờ <strong>{pending.email}</strong> trả lời · hết hạn {dateLabel(pending.expiresAt)}.</p>
          <button type="button" className="own-btn secondary" disabled={disabled || busy || cooling} onClick={() => send(pending.email)}>
            {cooling ? 'Đã gửi, chờ 60 giây' : 'Gửi lại'}
          </button>{' '}
          <button type="button" className="own-btn danger" disabled={disabled || busy} onClick={() => run(() => invitationApi.revokeExecutorInvitation(vaultId, pending.id), 'Đã thu hồi lời mời.')}>
            Thu hồi lời mời
          </button>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); send(email) }} noValidate aria-label="Mời người thi hành qua email">
          <p><strong>Kho chưa có người thi hành.</strong> Hãy mời qua email (người chưa có tài khoản cũng nhận được) hoặc chọn từ danh sách bên dưới.</p>
          {ended && <p>Lời mời gần nhất gửi {latest.email}: {invitationStatusMeta(latest.status).label.toLowerCase()}.</p>}
          <label className="own-field">Email người thi hành
            <input type="email" aria-label="Email người thi hành" value={email} onChange={(e) => setEmail(e.target.value)} disabled={disabled} />
          </label>
          <button type="submit" className="own-btn" disabled={disabled || busy || cooling}>{cooling ? 'Đã gửi, chờ 60 giây' : 'Gửi lời mời'}</button>
        </form>
      )}
    </div>
  )
}
