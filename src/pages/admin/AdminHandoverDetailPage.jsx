import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import * as adminApi from '../../callapi/adminApi'
import { useAdminResource } from '../../hooks/useAdminResource'
import { useAuth } from '../../hooks/useAuth'
import { getSessionRevision } from '../../utils/tokenStorage'
import { allowedAdminActions, ADMIN_ACTIONS, ADMIN_ERRORS, adminCaseStatusMeta } from '../../utils/adminHandover'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import PageHeader from '../../components/common/PageHeader'
import DataTable from '../../components/common/DataTable'
import Alert from '../../components/common/Alert'
import StatusBadge from '../../components/common/StatusBadge'
import CaseAssetsPanel from '../../components/executor/CaseAssetsPanel'
import CaseTimeline from '../../components/executor/CaseTimeline'
import AdminHandoverActionModal from '../../components/admin/AdminHandoverActionModal'
import '../../styles/executor.css'
import '../../styles/admin.css'
import '../../styles/adminWorkflow.css'

export default function AdminHandoverDetailPage() {
  const { caseId } = useParams(), { user } = useAuth()
  if (!/^\d+$/.test(caseId) || Number(caseId) < 1 || Number(caseId) > 2147483647) return <><PageHeader title="Hồ sơ bàn giao" backTo="/admin/handovers" /><Alert>Mã hồ sơ không hợp lệ.</Alert></>
  return <HandoverDetail key={`${user?.userId}:${getSessionRevision()}:${caseId}`} caseId={Number(caseId)} />
}

function HandoverDetail({ caseId }) {
  const resource = useAdminResource('getHandoverCase', [caseId])
  const [action, setAction] = useState(null), [busy, setBusy] = useState(false), [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState(''), [uncertain, setUncertain] = useState(false)
  const lock = useRef(false), alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const record = resource.data
  const actions = record?.caseId === caseId && !resource.loading && !resource.error ? allowedAdminActions(record) : []
  const check = async () => {
    if (lock.current) return
    setBusy(true)
    try { const data = await resource.reload(); if (data && alive.current) { setUncertain(false); setActionError('Dữ liệu đã tải lại. Hãy xem trạng thái mới và xác nhận lại nếu vẫn phù hợp.') } }
    catch { if (alive.current) setActionError('Chưa tải được trạng thái mới. Không gửi lại thao tác lúc này.') }
    finally { if (alive.current) setBusy(false) }
  }
  const submit = async (reason, executorUserId) => {
    if (lock.current || uncertain || !actions.includes(action)) return
    lock.current = true; setBusy(true); setActionError(''); setNotice('')
    const revision = getSessionRevision(), current = () => alive.current && revision === getSessionRevision()
    let succeeded = false
    try {
      let response
      if (action === 'executor') response = await adminApi.reassignExecutor(caseId, { executorUserId, reason })
      if (action === 'verifier') response = await adminApi.reassignVerifier(caseId, reason)
      if (action === 'cancel') response = await adminApi.cancelHandoverCase(caseId, reason)
      if (!current()) return
      if (response?.caseId !== caseId || response.status !== { executor: 'Pending_Executor', verifier: 'Pending_Legal', cancel: 'Cancelled' }[action] || typeof response.caseNumber !== 'string' || typeof response.version !== 'string') {
        setUncertain(true); setActionError('Chưa xác định kết quả: máy chủ phản hồi thiếu dữ liệu hồ sơ. Hãy kiểm tra trạng thái hiện tại trước khi thử lại.'); return
      }
      succeeded = true; setAction(null); setNotice('Thao tác đã được ghi nhận.')
      await resource.reload()
    } catch (error) {
      if (!current()) return
      if (succeeded) setNotice('Thao tác đã được ghi nhận nhưng chưa tải lại được hồ sơ. Vui lòng tải lại trước khi thao tác tiếp.')
      else if (error.status === 0 || error.status === 408 || error.status === 409 || error.status >= 500) {
        setUncertain(true)
        setActionError(error.status === 409 ? translateApiError(error, ADMIN_ERRORS) : 'Chưa xác định kết quả yêu cầu. Hãy kiểm tra trạng thái hiện tại trước khi thử lại.')
        if (error.status === 409) await resource.reload().catch(() => {})
      } else setActionError(translateApiError(error, ADMIN_ERRORS))
    } finally { if (current()) { lock.current = false; setBusy(false) } }
  }
  const fields = record ? [
    ['Kho tài sản', record.vaultName], ['Chủ sở hữu', record.ownerName], ['Executor', record.executorName ?? 'Chưa được phân công'], ['Loại yêu cầu', record.requestType],
    ['Ngày khởi tạo', formatDateTime(record.initiatedAt)], ['Hạn tiếp nhận', formatDateTime(record.executorAcceptDeadline)], ['Ngày gửi thẩm định', formatDateTime(record.submittedAt)],
    ['Bắt đầu bàn giao', formatDateTime(record.releasedAt)], ['Hoàn tất', formatDateTime(record.completedAt)],
  ] : []
  return <div className="ex-page">
    <PageHeader title={record?.caseNumber ?? 'Hồ sơ bàn giao'} backTo="/admin/handovers" badge={record ? <StatusBadge {...adminCaseStatusMeta(record.status)} /> : null}
      actions={<div className="av-actions">{!uncertain && actions.map(type => <button key={type} type="button" className={`av-btn is-sm${type === 'cancel' ? ' is-danger' : ''}`} disabled={busy} onClick={() => { setAction(type); setActionError('') }}>{ADMIN_ACTIONS[type].label}</button>)}</div>} />
    <Alert variant="success">{notice}</Alert>
    {uncertain && <div className="av-alert" role="alert"><div>Kết quả thao tác chưa được xác nhận. Không gửi lại trước khi kiểm tra dữ liệu mới.<div className="mt-2"><button type="button" className="av-ghost-btn is-sm" disabled={busy} onClick={check}>Kiểm tra trạng thái hiện tại</button></div></div></div>}
    {resource.loading ? <DataTable columns={[]} loading /> : resource.error || !record || record.caseId !== caseId ? <DataTable columns={[]} error={resource.error ? translateApiError(resource.error) : 'Dữ liệu hồ sơ chưa đầy đủ.'} onRetry={() => resource.reload().catch(() => {})} /> : <>
      <section className="av-panel"><h2 className="ex-panel-title">Thông tin hồ sơ</h2><dl className="ad-details">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
        {record.vaultDescription && <p>{record.vaultDescription}</p>}{record.cancelReason && <p><strong>Lý do hủy:</strong> {record.cancelReason}</p>}{record.declineReason && <p><strong>Lý do từ chối:</strong> {record.declineReason}</p>}
      </section>
      <CaseAssetsPanel assets={Array.isArray(record.assets) ? record.assets.map(a => ({ ...a, handoverInstructions: null })) : []} />
      <section className="av-panel"><h2 className="ex-panel-title">Tài liệu hồ sơ</h2><DataTable caption="Tài liệu hồ sơ" rows={Array.isArray(record.documents) ? record.documents : []} rowKey="documentId" columns={[
        { key: 'fileName', label: 'Tên tài liệu' }, { key: 'documentType', label: 'Loại' }, { key: 'status', label: 'Trạng thái' }, { key: 'createdAt', label: 'Ngày nộp', render: d => formatDateTime(d.createdAt) },
      ]} emptyTitle="Chưa có tài liệu" /></section>
      <section className="av-panel"><h2 className="ex-panel-title">Các vòng thẩm định</h2><p className="av-muted">Chưa có thông tin danh tính người thẩm định trong dữ liệu hồ sơ được cung cấp.</p>
        <DataTable rows={Array.isArray(record.reviews) ? record.reviews : []} rowKey="verificationId" caption="Các vòng thẩm định" emptyTitle="Chưa có vòng thẩm định" columns={[
          { key: 'round', label: 'Vòng' }, { key: 'status', label: 'Kết quả' }, { key: 'assignmentMethod', label: 'Phân công' }, { key: 'submittedAt', label: 'Ngày gửi', render: r => formatDateTime(r.submittedAt) }, { key: 'reviewedAt', label: 'Ngày quyết định', render: r => formatDateTime(r.reviewedAt) }, { key: 'comment', label: 'Nhận xét' },
        ]} />
      </section><CaseTimeline entries={Array.isArray(record.timeline) ? record.timeline : []} statusMeta={adminCaseStatusMeta} />
    </>}
    {action && <AdminHandoverActionModal action={action} record={record ?? { caseNumber: `#${caseId}` }} onHide={() => { if (!busy) setAction(null) }} onSubmit={submit} busy={busy} error={actionError} canSubmit={!uncertain && actions.includes(action)} onCheck={check} />}
  </div>
}
