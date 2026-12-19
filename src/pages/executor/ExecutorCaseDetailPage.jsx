import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PlayCircle, Send } from 'lucide-react'
import * as executorApi from '../../callapi/executorApi'
import Alert from '../../components/common/Alert'
import ConfirmModal from '../../components/common/ConfirmModal'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import CaseAssetsPanel from '../../components/executor/CaseAssetsPanel'
import CaseDocumentsPanel from '../../components/executor/CaseDocumentsPanel'
import OwnerProofOfLifePanel from '../../components/executor/OwnerProofOfLifePanel'
import ExecutorCompleteAction from '../../components/executor/ExecutorCompleteAction'
import CaseTimeline from '../../components/executor/CaseTimeline'
import ReasonModal from '../../components/executor/ReasonModal'
import CaseChatLauncher from '../../components/handover/CaseChatLauncher'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { useAuth } from '../../hooks/useAuth'
import { getSessionRevision } from '../../utils/tokenStorage'
import {
  DECLINE_REASON_MAX, SUBMIT_NOTE_MAX, canEditEvidence, canRespondToCase, canReleaseCase, canSubmitCase, isHandoverOpen, receiptProgress,
  caseStatusMeta, groupForStatus, validateDeclineReason,
} from '../../utils/handoverStatus'
import '../../styles/executor.css'

const BACK_LABELS = {
  orders: 'Hồ sơ được giao', pending: 'Chờ thẩm định', approved: 'Pháp lý đã duyệt', 'in-progress': 'Đang bàn giao', history: 'Lịch sử hoàn tất',
}

const REVIEW_STATUS = {
  Pending: { label: 'Đang chờ', tone: 'info' },
  Approved: { label: 'Đã duyệt', tone: 'success' },
  Rejected: { label: 'Từ chối', tone: 'danger' },
  Additional_Info: { label: 'Yêu cầu bổ sung', tone: 'warning' },
}

const validateNote = (v) => ((v ?? '').length > SUBMIT_NOTE_MAX ? `Ghi chú tối đa ${SUBMIT_NOTE_MAX} ký tự.` : '')

/** /executor/cases/:caseId — chi tiết hồ sơ bàn giao và các thao tác của người thi hành. */
export default function ExecutorCaseDetailPage() {
  const { caseId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [checkedReload, setCheckedReload] = useState(0)
  const [notice, setNotice] = useState('')
  const [action, setAction] = useState(null) // 'accept' | 'decline' | 'submit' | 'release'
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    executorApi.getCase(caseId)
      .then((res) => {
        if (cancelled) return
        setData(res)
        setError('')
        setCheckedReload(reloadTick)
      })
      .catch((err) => {
        if (!cancelled) setError(translateApiError(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [caseId, reloadTick])

  const reload = () => {
    setError('')
    setReloadTick((t) => t + 1)
  }

  const open = (type) => {
    setActionError('')
    setAction(type)
  }
  const close = () => {
    if (!busy) setAction(null)
  }

  const run = async (fn, message) => {
    setBusy(true)
    setActionError('')
    try {
      await fn()
      setAction(null)
      setNotice(message)
      reload()
    } catch (err) {
      setActionError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !data) {
    return <DataTable columns={[]} loading />
  }
  if (error && !data) {
    return (
      <div className="ex-page">
        <PageHeader title="Hồ sơ bàn giao" backTo="/executor/orders" backLabel="Hồ sơ được giao" />
        <DataTable columns={[]} error={error} onRetry={() => { setLoading(true); reload() }} />
      </div>
    )
  }

  const c = data
  const group = groupForStatus(c.status)
  const latestReview = [...(c.reviews ?? [])].sort((a, b) => b.round - a.round)[0]
  const returned = ['Additional_Info', 'Rejected'].includes(c.status) && latestReview?.comment
  const progress = receiptProgress(c.assets)

  const infoRows = [
    ['Kho', c.vaultName],
    ['Chủ sở hữu', c.ownerName],
    ['Người thi hành', c.executorName ?? '—'],
    ['Ngày tạo', formatDateTime(c.initiatedAt)],
    c.executorAcceptDeadline && ['Hạn tiếp nhận', formatDateTime(c.executorAcceptDeadline)],
    c.submittedAt && ['Gửi thẩm định', formatDateTime(c.submittedAt)],
    c.releasedAt && ['Mở bàn giao', formatDateTime(c.releasedAt)],
    c.completedAt && ['Hoàn tất', formatDateTime(c.completedAt)],
    c.declinedAt && ['Từ chối lúc', formatDateTime(c.declinedAt)],
    c.cancelledAt && ['Hủy lúc', formatDateTime(c.cancelledAt)],
  ].filter(Boolean)

  const actions = (
    <div className="ex-action-bar">
      {canRespondToCase(c.status) && (
        <>
          <button type="button" className="av-btn is-sm" onClick={() => open('accept')}>Tiếp nhận hồ sơ</button>
          <button type="button" className="av-ghost-btn is-sm" onClick={() => open('decline')}>Từ chối</button>
        </>
      )}
      {canReleaseCase(c.status) && (
        <button type="button" className="av-btn is-sm" onClick={() => open('release')}>
          <PlayCircle size={16} aria-hidden="true" /> Bắt đầu bàn giao
        </button>
      )}
      {canSubmitCase(c.status) && (
        <button
          type="button"
          className="av-btn is-sm"
          onClick={() => open('submit')}
          disabled={!(c.documents ?? []).length}
          title={(c.documents ?? []).length ? undefined : 'Cần nộp ít nhất một chứng cứ trước khi gửi'}
        >
          <Send size={16} aria-hidden="true" /> {c.status === 'Draft' ? 'Gửi thẩm định' : 'Gửi lại thẩm định'}
        </button>
      )}
      {isHandoverOpen(c.status) && String(c.caseId) === caseId && user?.roles.includes('Executor') &&
        c.executorId != null && String(c.executorId) === String(user.userId) && (
        <ExecutorCompleteAction
          key={`${getSessionRevision()}:${c.caseId}:${c.vaultId}`}
          caseId={c.caseId}
          vaultId={c.vaultId}
          executorId={user.userId}
          caseCheck={checkedReload === reloadTick ? 'ready' : error ? 'error' : 'checking'}
          onRefresh={reload}
          onCompleted={() => { setNotice('Đã hoàn tất bàn giao.'); reload() }}
        />
      )}
    </div>
  )

  return (
    <div className="ex-page">
      <PageHeader
        title={`Hồ sơ ${c.caseNumber}`}
        subtitle={`Kho "${c.vaultName}" của ${c.ownerName}`}
        backTo={`/executor/${group}`}
        backLabel={BACK_LABELS[group]}
        badge={<StatusBadge {...caseStatusMeta(c.status)} />}
        actions={actions}
      />
      <Alert variant="success">{notice}</Alert>
      {error && <Alert>{error}</Alert>}
      {canSubmitCase(c.status) && !(c.documents ?? []).length && (
        <Alert variant="mock">Cần nộp ít nhất một tệp chứng cứ (không bắt buộc là giấy chứng tử) thì mới gửi thẩm định được.</Alert>
      )}
      {returned && (
        <Alert variant={c.status === 'Rejected' ? 'error' : 'mock'}>
          <strong>{c.status === 'Rejected' ? 'Người thẩm định đã từ chối:' : 'Người thẩm định yêu cầu bổ sung:'}</strong> {latestReview.comment}
        </Alert>
      )}
      {canReleaseCase(c.status) && (
        <Alert variant="mock">Pháp lý đã duyệt. Bấm <strong>Bắt đầu bàn giao</strong> để mở quyền truy cập tài sản cho người thụ hưởng.</Alert>
      )}
      {isHandoverOpen(c.status) && (
        <Alert variant="mock">
          Người thi hành được phân công xác nhận hoàn tất hồ sơ khi đã xử lý xong việc bàn giao.
          {progress.total > 0 && <> Tiến độ tiếp nhận: <strong>đã nhận {progress.received}/{progress.total}</strong>.</>}
        </Alert>
      )}
      {c.declineReason && <Alert variant="mock">Lý do từ chối tiếp nhận: {c.declineReason}</Alert>}
      {c.cancelReason && <Alert variant="mock">Lý do hủy: {c.cancelReason}</Alert>}

      <div className="ex-detail-grid">
        <div className="ex-stack">
          <section className="av-panel" aria-labelledby="ex-info-title">
            <h2 id="ex-info-title" className="ex-panel-title">Thông tin hồ sơ</h2>
            <dl className="ex-kv">
              {infoRows.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            {c.vaultHandoverInstructions && (
              <>
                <div className="av-divider" />
                <h3 className="fs-6 fw-semibold">Hướng dẫn bàn giao của chủ sở hữu</h3>
                <p className="mb-0" style={{ whiteSpace: 'pre-line' }}>{c.vaultHandoverInstructions}</p>
              </>
            )}
          </section>

          <OwnerProofOfLifePanel data={c} />

          <CaseDocumentsPanel
            caseId={c.caseId}
            documents={c.documents ?? []}
            editable={canEditEvidence(c.status)}
            onUploaded={reload}
          />
          <CaseAssetsPanel assets={c.assets ?? []} />
        </div>

        <div className="ex-stack">
          <section className="av-panel" aria-labelledby="ex-review-title">
            <h2 id="ex-review-title" className="ex-panel-title">Thẩm định pháp lý</h2>
            {(c.reviews ?? []).length === 0 ? (
              <p className="av-muted mb-0">Chưa gửi thẩm định lần nào.</p>
            ) : (
              <ul className="list-unstyled mb-0 d-flex flex-column gap-3">
                {[...c.reviews].sort((a, b) => b.round - a.round).map((r) => (
                  <li key={r.verificationId}>
                    <div className="d-flex justify-content-between gap-2 flex-wrap">
                      <strong>Lần {r.round}</strong>
                      <StatusBadge {...(REVIEW_STATUS[r.status] ?? { label: r.status, tone: 'neutral' })} />
                    </div>
                    <div className="av-muted fs-14">Gửi {formatDateTime(r.submittedAt)}{r.reviewedAt && ` · Xử lý ${formatDateTime(r.reviewedAt)}`}</div>
                    {r.submissionNote && <div className="fs-14 mt-1">Ghi chú gửi: {r.submissionNote}</div>}
                    {r.comment && <div className="fs-14 mt-1">Nhận xét: {r.comment}</div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <CaseTimeline entries={c.timeline ?? []} />
        </div>
      </div>

      <CaseChatLauncher
        key={c.caseId}
        caseId={c.caseId}
        status={c.status}
        downloadAttachment={(documentId) => executorApi.downloadCaseDocument(c.caseId, documentId)}
      />

      <ConfirmModal
        show={action === 'accept'}
        onHide={close}
        onConfirm={() => run(() => executorApi.acceptCase(c.caseId), 'Đã tiếp nhận hồ sơ. Hãy nộp giấy tờ rồi gửi thẩm định.')}
        title="Tiếp nhận hồ sơ"
        message={`Tiếp nhận hồ sơ ${c.caseNumber}. Sau đó bạn nộp giấy tờ liên quan (giấy chứng tử nếu có) và gửi thẩm định.`}
        confirmLabel="Tiếp nhận"
        loading={busy}
        error={actionError}
      />
      <ReasonModal
        key={`decline-${action === 'decline'}`}
        show={action === 'decline'}
        onHide={close}
        onSubmit={(reason) => run(async () => {
          await executorApi.declineCase(c.caseId, reason)
          navigate('/executor/history')
        }, 'Đã từ chối tiếp nhận hồ sơ.')}
        title="Từ chối tiếp nhận hồ sơ"
        subtitle={`Hồ sơ ${c.caseNumber} — chủ sở hữu sẽ thấy lý do.`}
        label="Lý do từ chối"
        placeholder="Ví dụ: Tôi không thể đảm nhận hồ sơ này."
        confirmLabel="Từ chối"
        variant="danger"
        maxLength={DECLINE_REASON_MAX}
        validate={validateDeclineReason}
        error={actionError}
        loading={busy}
      />
      <ReasonModal
        key={`release-${action === 'release'}`}
        show={action === 'release'}
        onHide={close}
        onSubmit={(note) => run(() => executorApi.releaseCase(c.caseId, note), 'Đã bắt đầu bàn giao. Người thụ hưởng có thể truy cập tài sản.')}
        title="Bắt đầu bàn giao"
        subtitle="Mở quyền truy cập tài sản cho người thụ hưởng. Thao tác này không hoàn tác được."
        label="Ghi chú (không bắt buộc)"
        placeholder="Ví dụ: Đã thông báo cho người thụ hưởng."
        confirmLabel="Bắt đầu bàn giao"
        maxLength={SUBMIT_NOTE_MAX}
        validate={validateNote}
        error={actionError}
        loading={busy}
      />
      <ReasonModal
        key={`submit-${action === 'submit'}`}
        show={action === 'submit'}
        onHide={close}
        onSubmit={(note) => run(() => executorApi.submitCase(c.caseId, note), 'Đã gửi hồ sơ cho người thẩm định.')}
        title={c.status === 'Draft' ? 'Gửi thẩm định pháp lý' : 'Gửi lại thẩm định'}
        subtitle="Người thẩm định độc lập sẽ xem giấy tờ và quyết định duyệt, từ chối hoặc yêu cầu bổ sung."
        label="Ghi chú cho người thẩm định (không bắt buộc)"
        placeholder="Ví dụ: Đã bổ sung giấy tờ theo yêu cầu."
        confirmLabel="Gửi thẩm định"
        maxLength={SUBMIT_NOTE_MAX}
        validate={validateNote}
        error={actionError}
        loading={busy}
      />
    </div>
  )
}
