import { translateApiError } from '../../utils/apiErrors'
import { useState } from 'react'
import { ownerAccountApi as api } from '../../callapi/ownerAccountApi'
import { ownerApi } from '../../services/owner'
import { useAuth } from '../../hooks/useAuth'
import { dateLabel } from '../../utils/owner/rules'
import OwnerDialog from './OwnerDialog'
import AvModal from '../common/AvModal'

function AccountForm({ action, profile, onClose, onSave, session }) {
  const [fullName, setFullName] = useState(profile.fullName || ''), [phone, setPhone] = useState(profile.phone || '')
  const [password, setPassword] = useState(''), [newPassword, setNewPassword] = useState(''), [code, setCode] = useState('')
  const [method, setMethod] = useState('Email'), [setup, setSetup] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const { replaceSession, updateProfile, logout } = useAuth()
  async function prepare(kind) {
    if (busy) return
    setBusy(true); setError(''); setSetup(null); setCode('')
    try {
      if (kind === 'Totp') setSetup(await api.setupTotp(password))
      else if (kind === 'disable') await api.requestDisableCode()
      else if (kind === 'password') await api.requestPasswordCode()
      else await api.setupEmail()
      if (kind === 'Email' || kind === 'Totp') setMethod(kind)
      if (kind !== 'Totp') setSetup({ sent: true })
    } catch (err) { setError(translateApiError(err)) }
    finally { setBusy(false) }
  }
  return <OwnerDialog title={{ profile: 'Cập nhật thông tin tài khoản', password: profile.hasPassword ? 'Đổi mật khẩu' : 'Thiết lập mật khẩu', twoFactor: 'Quản lý xác thực hai bước', revoke: 'Thu hồi phiên đăng nhập?' }[action]} confirmLabel="Lưu thay đổi" onClose={onClose} onConfirm={async () => {
    if (busy) return false
    let result
    if (action === 'profile') { result = await ownerApi.updateProfile({ fullName, phone }); updateProfile(result) }
    if (action === 'password') {
      result = profile.hasPassword ? await api.changePassword({ currentPassword: password, newPassword }) : await api.setPassword({ code, newPassword })
      await replaceSession(result)
    }
    if (action === 'twoFactor') {
      if (!code.trim()) throw new Error('Nhập mã xác thực hoặc mã khôi phục.')
      if (profile.twoFactorEnabled) { result = await api.disableTwoFactor(password, code); await replaceSession(result) }
      else {
        if (!setup) throw new Error('Yêu cầu mã email hoặc thiết lập ứng dụng trước khi xác nhận.')
        result = method === 'Totp' ? await api.enableTotp(code) : await api.enableEmail(code)
        await replaceSession(result.tokens)
      }
    }
    if (action === 'revoke') { await api.revokeSession(session.id); if (session.isCurrent) logout() }
    setPassword(''); setNewPassword(''); setCode(''); setSetup(null)
    onSave(result?.recoveryCodes)
  }}>
    {action === 'profile' && <><label className="own-field">Họ tên<input aria-label="Họ tên" maxLength={100} value={fullName} onChange={e => setFullName(e.target.value)} /></label><label className="own-field">Số điện thoại<input aria-label="Số điện thoại" maxLength={20} value={phone} onChange={e => setPhone(e.target.value)} /></label><p>Email và vai trò được quản lý bởi hệ thống.</p></>}
    {(action === 'password' && profile.hasPassword || action === 'twoFactor' && profile.hasPassword) && <label className="own-field">Mật khẩu hiện tại<input aria-label="Mật khẩu hiện tại" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>}
    {action === 'password' && <><label className="own-field">Mật khẩu mới<input aria-label="Mật khẩu mới" type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label><p>Từ 12 đến 128 ký tự, có chữ và số. Các phiên cũ sẽ hết hiệu lực sau khi thay đổi.</p>{!profile.hasPassword && <button className="own-btn secondary" disabled={busy} onClick={() => prepare('password')}>Gửi mã thiết lập mật khẩu</button>}</>}
    {action === 'twoFactor' && !profile.twoFactorEnabled && <div className="own-inline-actions"><button className="own-btn secondary" disabled={busy} onClick={() => prepare('Email')}>Gửi mã qua email</button><button className="own-btn secondary" disabled={busy} onClick={() => prepare('Totp')}>Thiết lập TOTP</button></div>}
    {action === 'twoFactor' && profile.twoFactorEnabled && <><p>Xác nhận để tắt xác thực hai bước. Có thể dùng mã khôi phục còn hiệu lực.</p>{profile.twoFactorMethod === 'Email' && <button className="own-btn secondary" disabled={busy} onClick={() => prepare('disable')}>Gửi mã tắt 2FA</button>}</>}
    {(action === 'twoFactor' || action === 'password' && !profile.hasPassword) && <label className="own-field">Mã xác thực<input aria-label="Mã xác thực" autoComplete="one-time-code" maxLength={32} value={code} onChange={e => setCode(e.target.value)} /></label>}
    {setup?.manualKey && <div className="own-note"><p>Nhập khóa này vào ứng dụng xác thực: <code>{setup.manualKey}</code></p><p>Chỉ hiển thị trong hộp thoại này. Không chia sẻ khóa thiết lập.</p></div>}
    {setup?.sent && <p role="status">Đã gửi yêu cầu. Kiểm tra email của tài khoản.</p>}
    {busy && <p role="status">Đang gửi yêu cầu…</p>}{error && <p role="alert" className="own-error">{error}</p>}
    {action === 'revoke' && <p>Phiên {session.isCurrent ? 'hiện tại' : 'đã chọn'} sẽ bị thu hồi. {session.isCurrent ? 'Bạn sẽ đăng xuất.' : 'Thiết bị đó cần đăng nhập lại.'}</p>}
  </OwnerDialog>
}

export default function OwnerAccountControls({ profile, onRefresh }) {
  const [action, setAction] = useState(null), [sessions, setSessions] = useState(null), [selected, setSelected] = useState(null)
  const [twoFactor, setTwoFactor] = useState(null)
  const [codes, setCodes] = useState(null), [notice, setNotice] = useState(''), [error, setError] = useState(''), [loading, setLoading] = useState(false)
  return <>
    <div className="own-inline-actions"><button className="own-btn secondary" disabled={!profile} onClick={() => setAction('profile')}>Sửa thông tin</button><button className="own-btn secondary" disabled={!profile} onClick={() => setAction('password')}>{profile?.hasPassword === false ? 'Thiết lập mật khẩu' : 'Đổi mật khẩu'}</button><button className="own-btn secondary" disabled={!profile || typeof profile.twoFactorEnabled !== 'boolean'} onClick={async () => { setLoading(true); setError(''); try { setTwoFactor(await api.twoFactor()); setAction('twoFactor') } catch (err) { setError(translateApiError(err)) } finally { setLoading(false) } }}>Quản lý 2FA</button><button className="own-btn secondary" disabled={loading} onClick={async () => { setLoading(true); setError(''); try { setSessions(await api.sessions()) } catch (err) { setError(translateApiError(err)) } finally { setLoading(false) } }}>Quản lý phiên</button></div>
    {notice && <p className="own-success" role="status">{notice}</p>}{error && <p className="own-error" role="alert">{error}</p>}
    {sessions && <section className="own-panel own-pad"><h3>Phiên đăng nhập</h3>{sessions.length === 0 ? <p>Không có phiên đang hoạt động.</p> : sessions.map(session => <div className="own-history" key={session.id}><span>{session.isCurrent ? 'Phiên hiện tại' : 'Thiết bị khác'} · {dateLabel(session.lastUsedAt)} · hết hạn {dateLabel(session.expiresAt)}</span><button className="own-btn danger" onClick={() => { setSelected(session); setAction('revoke') }}>Thu hồi phiên</button></div>)}</section>}
    {action && profile && <AccountForm key={action} action={action} profile={action === 'twoFactor' && twoFactor ? { ...profile, twoFactorEnabled: twoFactor.enabled, twoFactorMethod: twoFactor.method } : profile} session={selected} onClose={() => setAction(null)} onSave={recovery => { setCodes(recovery || null); setNotice('Đã cập nhật theo phản hồi hệ thống.'); setSessions(null); onRefresh() }} />}
    {codes && <AvModal show title="Mã khôi phục — chỉ hiển thị lần này" onHide={() => setCodes(null)} footer={<button className="own-btn" onClick={() => setCodes(null)}>Đã lưu an toàn</button>}><p>Lưu ở nơi an toàn. Mỗi mã dùng một lần; khi đóng sẽ không hiển thị lại.</p><ul>{codes.map(code => <li key={code}><code>{code}</code></li>)}</ul></AvModal>}
  </>
}
