import { translateApiError } from '../../utils/apiErrors'
import { useEffect, useRef, useState } from 'react'
import { ownerApi } from '../../services/owner'
import { dateLabel } from '../../utils/owner/rules'
import { USE_MOCK } from '../../utils/env'
import OwnerDialog from './OwnerDialog'

// Mirrors OwnerHalt transitions for presentation; Backend rechecks state and ownership.
const HALT_STATES = USE_MOCK
  ? ['WAITING_FOR_EVIDENCE', 'UNDER_REVIEW', 'MORE_EVIDENCE_REQUIRED', 'APPROVED', 'REJECTED', 'IN_HANDOVER', 'COMPLETED']
  : ['Pending_Executor', 'Draft', 'Pending_Legal', 'Additional_Info', 'Approved']
const canHaltCase = status => HALT_STATES.includes(status)

function HaltForm({ caseId, onClose, onSuccess, onConflict }) {
  const [reason, setReason] = useState(''), [otp, setOtp] = useState('')
  const [expiresAt, setExpiresAt] = useState(null), [sending, setSending] = useState(false), [error, setError] = useState('')
  const controller = useRef(null), mounted = useRef(true), requesting = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; controller.current?.abort() }
  }, [])
  async function requestOtp() {
    if (requesting.current) return
    requesting.current = true; setSending(true); setError(''); setOtp('')
    const request = new AbortController(); controller.current = request
    try {
      const response = await ownerApi.requestHaltOtp({ caseId, signal: request.signal })
      if (!request.signal.aborted && mounted.current) setExpiresAt(response.expiresAt)
    } catch (err) {
      if (mounted.current && !request.signal.aborted) setError(err.status === 429 ? 'Yêu cầu quá nhiều lần. Vui lòng chờ rồi thử lại.' : translateApiError(err))
    } finally { requesting.current = false; if (mounted.current) setSending(false) }
  }
  return <OwnerDialog title="Báo còn hoạt động" confirmLabel="Báo còn hoạt động" onClose={onClose} onConfirm={async () => {
    if (sending) return false
    if (!USE_MOCK && !reason.trim()) throw new Error('Nhập lý do dừng hồ sơ.')
    if (reason.length > 1000 || !/^\d{6}$/.test(otp)) throw new Error('Nhập mã OTP 6 chữ số; ghi chú tối đa 1000 ký tự.')
    if (!expiresAt) throw new Error('OTP đã hết hạn hoặc chưa được yêu cầu. Hãy yêu cầu OTP mới.')
    const request = new AbortController(); controller.current = request
    try {
      const response = await ownerApi.haltCase(caseId, { reason, otpCode: otp }, { signal: request.signal })
      if (request.signal.aborted || !mounted.current) return false
      setOtp(''); await onSuccess(response)
    } catch (err) {
      if (request.signal.aborted || !mounted.current) return false
      setOtp('')
      if (err.status === 409) onConflict()
      throw new Error(err.status === 429 ? 'Yêu cầu quá nhiều lần. Vui lòng chờ trước khi thử lại.' : translateApiError(err), { cause: err })
    }
  }}>
    <div className="own-note">{USE_MOCK ? 'Đóng băng quyền ngay sau xác thực OTP, kể cả hồ sơ COMPLETED. Chỉ khôi phục sau khi xác minh Owner và chưa có tài sản được bàn giao.' : 'Hệ thống hủy hồ sơ đủ điều kiện sau khi xác thực OTP.'}</div>
    <label className="own-field">{USE_MOCK ? 'Ghi chú (tùy chọn)' : 'Lý do dừng hồ sơ'}<textarea required={!USE_MOCK} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></label>
    <button className="own-btn secondary" onClick={requestOtp} disabled={sending}>{sending ? 'Đang gửi OTP…' : 'Yêu cầu OTP'}</button>
    {expiresAt && <p>{USE_MOCK ? 'Mã mô phỏng đã sẵn sàng' : 'Mã được gửi đến email tài khoản'} · hết hạn: {dateLabel(expiresAt)}</p>}
    {error && <p role="alert" className="own-error">{error}</p>}
    <label className="own-field">Mã OTP<input aria-label="Mã OTP" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e => setOtp(e.target.value)} /></label>
  </OwnerDialog>
}

export default function OwnerEmergencyHalt({ record, onRefresh }) {
  const [open, setOpen] = useState(false), [result, setResult] = useState(null)
  return <><button className="own-btn danger" disabled={!canHaltCase(record?.status)} onClick={() => setOpen(true)}>Báo còn hoạt động</button>
    {result && <p role="status" className="own-success">{USE_MOCK ? 'Đã đóng băng hồ sơ' : 'Đã dừng hồ sơ'} {result.caseNumber || result.caseId} · {dateLabel(result.haltedAt)}.</p>}
    {!canHaltCase(record?.status) && <div className="own-note">{USE_MOCK ? 'Hồ sơ đang đóng băng hoặc đã hủy. Nếu đã có tài sản được bàn giao, cần xử lý thủ công.' : 'Trạng thái hiện tại không hỗ trợ dừng hồ sơ bằng OTP.'}</div>}
    {open && record && canHaltCase(record.status) && <HaltForm key={record.id} caseId={record.id} onClose={() => setOpen(false)} onConflict={onRefresh} onSuccess={async response => { setResult(response); setOpen(false); onRefresh(); await ownerApi.life().catch(() => {}) }} />}
  </>
}
