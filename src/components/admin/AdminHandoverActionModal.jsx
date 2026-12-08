import { useEffect, useRef, useState } from 'react'
import AvModal from '../common/AvModal'
import Alert from '../common/Alert'
import * as adminApi from '../../callapi/adminApi'
import { ADMIN_ACTIONS, adminCaseStatusMeta, validateAdminReason } from '../../utils/adminHandover'
import { translateApiError } from '../../utils/apiErrors'

export default function AdminHandoverActionModal({ action, record, onHide, onSubmit, busy, error, canSubmit, onCheck }) {
  const [reason, setReason] = useState(''), [fieldError, setFieldError] = useState('')
  const [manual, setManual] = useState(false), [executorId, setExecutorId] = useState('')
  const [query, setQuery] = useState({ search: '', page: 1 }), [lookup, setLookup] = useState({ loading: false, data: null, error: '' })
  const lookupSequence = useRef(0)
  useEffect(() => {
    if (action !== 'executor' || !manual) return undefined
    let current = true
    const sequence = ++lookupSequence.current
    const timer = setTimeout(() => {
      setLookup({ loading: true, data: null, error: '' })
      adminApi.listUsers({ role: 'Executor', status: 'Active', search: query.search.trim(), page: query.page, pageSize: 10 }).then(
        data => { if (current && lookupSequence.current === sequence) setLookup({ loading: false, data, error: '' }) },
        err => { if (current && lookupSequence.current === sequence) setLookup({ loading: false, data: null, error: translateApiError(err) }) },
      )
    }, 250)
    return () => { current = false; clearTimeout(timer) }
  }, [action, manual, query])
  const selected = lookup.data?.items?.find(u => u.userId === Number(executorId))
  const submit = e => {
    e.preventDefault()
    if (busy || !canSubmit) return
    const message = validateAdminReason(reason)
    setFieldError(message)
    if (message || (manual && (!selected || !selected.isAcceptingCases || selected.userId === record.ownerId || selected.userId === record.executorId))) return
    onSubmit(reason.trim(), manual ? Number(executorId) : null)
  }
  return <AvModal show onHide={busy ? undefined : onHide} closeDisabled={busy} title={ADMIN_ACTIONS[action].label} subtitle={record.caseNumber}>
    <form aria-label={ADMIN_ACTIONS[action].label} onSubmit={submit} noValidate>
      <Alert>{error}</Alert>
      <p className="av-hint">Trạng thái hiện tại: <strong>{adminCaseStatusMeta(record.status).label}</strong> · Executor: <strong>{record.executorName || 'Chưa có thông tin'}</strong></p>
      <p>{action === 'cancel' ? 'Bạn đang yêu cầu hủy hồ sơ này. Máy chủ sẽ kiểm tra trạng thái và xử lý các quyền bàn giao liên quan.' : action === 'verifier' ? 'Hệ thống sẽ chọn một người thẩm định thay thế đủ điều kiện. Bạn không thể chỉ định danh tính tại đây.' : 'Yêu cầu thay người thi hành cho hồ sơ này. Máy chủ quyết định điều kiện nhận hồ sơ cuối cùng.'}</p>
      {action === 'executor' && <>
        <label className="av-label" htmlFor="ad-executor-mode">Cách lựa chọn Executor</label>
        <select id="ad-executor-mode" className="av-input mb-3" disabled={busy} value={manual ? 'manual' : 'auto'} onChange={e => { setManual(e.target.value === 'manual'); setExecutorId('') }}>
          <option value="auto">Hệ thống tự lựa chọn</option><option value="manual">Chọn từ tài khoản Executor</option>
        </select>
        {manual && <div className="ad-lookup">
          <p className="av-hint">Danh sách tài khoản đang hoạt động, không phải danh sách đã xác nhận đủ điều kiện cho kho này. Hệ thống sẽ kiểm tra vai trò, năng lực tiếp nhận, hạn mức và quan hệ với kho khi gửi yêu cầu.</p>
          <input className="av-input mb-2" aria-label="Tìm tài khoản Executor" placeholder="Tên hoặc email" disabled={busy} value={query.search} onChange={e => { setQuery({ search: e.target.value, page: 1 }); setExecutorId('') }} />
          <Alert>{lookup.error}</Alert>
          <select className="av-input" aria-label="Tài khoản Executor thay thế" value={executorId} disabled={busy || lookup.loading} onChange={e => setExecutorId(e.target.value)}>
            <option value="">{lookup.loading ? 'Đang tải tài khoản…' : 'Chọn tài khoản'}</option>
            {(lookup.data?.items ?? []).map(u => <option key={u.userId} value={u.userId} disabled={!u.isAcceptingCases || u.userId === record.ownerId || u.userId === record.executorId}>{u.fullName} · {u.email}{u.isAcceptingCases ? '' : ' · Không nhận hồ sơ'}</option>)}
          </select>
          {selected && <p className="av-hint">Giới hạn tài khoản: {selected.maxActiveCases ?? 'Chưa có'} hồ sơ. Số hồ sơ đang nhận và eligibility theo kho chưa được API này cung cấp.</p>}
          <div className="av-actions"><button type="button" className="av-ghost-btn is-sm" disabled={busy || query.page <= 1} onClick={() => { setQuery(q => ({ ...q, page: q.page - 1 })); setExecutorId('') }}>Trang tài khoản trước</button><button type="button" className="av-ghost-btn is-sm" disabled={busy || !lookup.data || query.page * 10 >= lookup.data.totalCount} onClick={() => { setQuery(q => ({ ...q, page: q.page + 1 })); setExecutorId('') }}>Trang tài khoản sau</button></div>
        </div>}
      </>}
      <div className="av-field"><label className="av-label" htmlFor="ad-action-reason">Lý do<span className="av-required"> *</span></label>
        <textarea id="ad-action-reason" aria-label="Lý do" className="av-input ex-textarea" value={reason} maxLength={1000} disabled={busy} aria-required="true" aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? 'ad-reason-error' : undefined} onChange={e => { setReason(e.target.value); setFieldError('') }} />
        <div className="av-hint">{reason.length}/1000 ký tự</div>{fieldError && <div id="ad-reason-error" className="av-error">{fieldError}</div>}
      </div>
      {!canSubmit && <button type="button" className="av-ghost-btn is-sm" disabled={busy} onClick={onCheck}>Kiểm tra trạng thái hiện tại</button>}
      <div className="av-actions"><button type="button" className="av-ghost-btn is-sm" disabled={busy} onClick={onHide}>Đóng</button>
        <button type="submit" className={`av-btn is-sm${action === 'cancel' ? ' is-danger' : ''}`} disabled={busy || !canSubmit || (manual && (!selected || !selected.isAcceptingCases))}>{busy ? 'Đang xử lý…' : ADMIN_ACTIONS[action].confirm}</button>
      </div>
    </form>
  </AvModal>
}
