import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ownerApi, ownerDemo } from '../../services/owner'
import { loadOwnerScenario } from '../../services/owner/scenarios'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { translateApiError } from '../../utils/apiErrors'
import { dateLabel } from '../../utils/owner/rules'
import { ownerStatusLabel } from '../../pages/owner/labels'

export default function OwnerDemoPanel() {
  const { vaultId } = useOwner(), navigate = useNavigate()
  const invitations = useOwnerResource('invitations', vaultId), cases = useOwnerResource('caseOptions')
  const [scenario, setScenario] = useState('pending'), [email, setEmail] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const lock = useRef(false)
  async function run(fn) { if (lock.current) return; lock.current = true; setBusy(true); setError(''); try { await fn() } catch (e) { setError(translateApiError(e)) } finally { lock.current = false; setBusy(false) } }
  if (!ownerDemo) return null
  return <details className="own-panel own-pad mt-4"><summary className="own-text-link">Bảng demo · mô phỏng người nhận / xác minh / đồng hồ</summary><p className="own-note">Chỉ tác động dữ liệu Owner mô phỏng trong bộ nhớ. Không gửi email, không thay đổi nghiệp vụ các cổng khác. OTP demo: 123456. Tải lại trình duyệt sẽ đặt lại dữ liệu.</p><p>Đồng hồ dịch vụ mô phỏng: <strong>{dateLabel(ownerDemo.now())}</strong></p><fieldset className="border-0 p-0" disabled={busy}>
    <label className="own-field">Kịch bản demo<select aria-label="Kịch bản demo" value={scenario} onChange={e => setScenario(e.target.value)}>{[['empty', 'Tài khoản trống'], ['pending', 'Lời mời đang chờ'], ['draft', 'Đủ điều kiện · DRAFT'], ['active', 'Kế hoạch ACTIVE'], ['grace', 'Trong ân hạn'], ['case', 'Chờ chứng cứ · chưa bàn giao'], ['rejected', 'Hồ sơ bị từ chối'], ['approved', 'Đã phê duyệt · chưa bàn giao'], ['released', 'Đã bàn giao'], ['completed', 'Hoàn tất · CLOSED']].map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <div className="own-inline-actions"><button className="own-btn secondary" onClick={() => run(async () => { await loadOwnerScenario(ownerApi, ownerDemo, scenario); navigate('/owner/dashboard') })}>Nạp kịch bản demo</button>{[[60000, '+1 phút'], [300000, '+5 phút'], [86400000, '+1 ngày'], [604800000, '+7 ngày']].map(([ms, label]) => <button key={ms} className="own-btn secondary" onClick={() => run(() => ownerDemo.advance(ms))}>{label}</button>)}<button className="own-btn secondary" onClick={() => run(() => ownerDemo.failNext())}>Lỗi dịch vụ lần tới</button><button className="own-btn secondary" onClick={() => run(() => ownerDemo.stale())}>Mô phỏng dữ liệu cũ</button></div>
    <label className="own-field">Email người nhận mô phỏng<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email phải trùng lời mời" /></label>
    {invitations.data?.items.filter(i => i.status === 'PENDING').map(i => <div className="own-history" key={i.id}><span>{i.kind} · {i.email}</span><div className="own-inline-actions"><button className="own-btn secondary" onClick={() => run(() => ownerDemo.respond(i.id, email, true))}>Mô phỏng chấp nhận</button><button className="own-btn danger" onClick={() => run(() => ownerDemo.respond(i.id, email, false))}>Mô phỏng từ chối</button></div></div>)}
    {cases.data?.items.map(c => <div key={c.id}><p>Hồ sơ {c.id} · {ownerStatusLabel(c.status)} · {c.status}</p>{c.status === 'ON_HOLD' ? <div className="own-inline-actions"><button className="own-btn secondary" onClick={() => run(() => ownerDemo.verifyOwner(c.id, true))}>Mô phỏng xác minh Owner thành công</button><button className="own-btn danger" onClick={() => run(() => ownerDemo.verifyOwner(c.id, false))}>Mô phỏng xác minh thất bại</button></div> : <div className="own-inline-actions">{({ WAITING_FOR_EVIDENCE: ['UNDER_REVIEW'], MORE_EVIDENCE_REQUIRED: ['UNDER_REVIEW'], UNDER_REVIEW: ['APPROVED', 'REJECTED', 'MORE_EVIDENCE_REQUIRED'], APPROVED: ['IN_HANDOVER'], IN_HANDOVER: ['COMPLETED'] }[c.status] || []).map(next => <button key={next} className="own-btn secondary" onClick={() => run(() => ownerDemo.caseTransition(c.id, next))}>Mô phỏng: {ownerStatusLabel(next)}</button>)}</div>}<p className="own-muted">Snapshot: {c.snapshot.assets.map(a => `${a.assetId} (${a.status})`).join(', ')}</p></div>)}
  </fieldset>{busy && <p role="status">Đang nạp mô phỏng…</p>}{error && <p role="alert" className="own-error">{error}</p>}</details>
}
