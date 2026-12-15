import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle2, FileQuestion, ShieldCheck, XCircle } from 'lucide-react'
import * as legalApi from '../../callapi/legalApi'
import Alert from '../../components/common/Alert'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import CaseAssetsPanel from '../../components/executor/CaseAssetsPanel'
import CaseTimeline from '../../components/executor/CaseTimeline'
import ReasonModal from '../../components/executor/ReasonModal'
import CaseChatLauncher from '../../components/handover/CaseChatLauncher'
import LegalDocumentsPanel from '../../components/legal/LegalDocumentsPanel'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import {
  DECISION_COMMENT_MAX, caseStatusMeta, legalGroupForStatus, reviewStatusMeta, validateDecisionComment,
} from '../../utils/handoverStatus'
import '../../styles/executor.css'

const BACK_LABELS = {
  pending: 'Hồ sơ chờ thẩm định', 'additional-requests': 'Yêu cầu bổ sung', rejected: 'Hồ sơ bị từ chối', approved: 'Đã duyệt',
}

const CONFLICT_MESSAGE = 'Hồ sơ vừa được cập nhật ở nơi khác. Đã tải lại dữ liệu mới nhất — vui lòng xem lại rồi thử lại.'

/** Cấu hình 3 quyết định thẩm định. */
const DECISIONS = {
  approve: {
    title: 'Duyệt hồ sơ',
    subtitle: 'Hồ sơ đủ điều kiện pháp lý. Quyết định được ký số và mở bước bàn giao cho người thi hành.',
    label: 'Nhận xét (không bắt buộc)',
    placeholder: 'Ví dụ: Giấy tờ hợp lệ, thông tin khớp với chủ sở hữu.',
    confirmLabel: 'Duyệt hồ sơ',
    required: false,
    call: legalApi.approveCase,
    notice: 'Đã duyệt hồ sơ. Người thi hành có thể tiến hành bàn giao.',
  },
  requestInfo: {
    title: 'Yêu cầu bổ sung',
    subtitle: 'Người thi hành sẽ thấy nhận xét này và nộp thêm giấy tờ rồi gửi lại.',
    label: 'Cần bổ sung gì',
    placeholder: 'Ví dụ: Bản quét giấy tờ bị mờ, vui lòng nộp bản rõ nét hơn.',
    confirmLabel: 'Gửi yêu cầu',
    required: true,
    call: legalApi.requestAdditionalInfo,
    notice: 'Đã gửi yêu cầu bổ sung cho người thi hành.',
  },
  reject: {
    title: 'Từ chối hồ sơ',
    subtitle: 'Người thi hành sẽ thấy lý do. Hồ sơ có thể được sửa và gửi lại.',
    label: 'Lý do từ chối',
    placeholder: 'Ví dụ: Thông tin trên giấy tờ không khớp với chủ sở hữu.',
    confirmLabel: 'Từ chối',
    required: true,
    variant: 'danger',
    call: legalApi.rejectCase,
    notice: 'Đã từ chối hồ sơ.',
  },
}

/** /verifier/cases/:caseId — xem hồ sơ, kiểm tra giấy tờ / chữ ký số và ra quyết định thẩm định. */
export default function LegalCaseDetailPage() {
  const { caseId } = useParams()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [notice, setNotice] = useState('')
  const [action, setAction] = useState(null) // 'approve' | 'requestInfo' | 'reject'
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    legalApi.getCase(caseId)
      .then((res) => {
        if (cancelled) return
        setData(res)
        setError('')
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

  const reload = () => setReloadTick((t) => t + 1)

  const open = (type) => {
    setActionError('')
    setNotice('')
    setAction(type)
  }
  const close = () => {
    if (!busy) setAction(null)
  }

  const decide = async (comment) => {
    const cfg = DECISIONS[action]
    setBusy(true)
    setActionError('')
    try {
      await cfg.call(data.caseId, { comment, version: data.version })
      setAction(null)
      setNotice(cfg.notice)
      reload()
    } catch (err) {
      // 409: hồ sơ đã đổi (version cũ / không còn chờ quyết định) → tải lại để có dữ liệu & version mới.
      if (err?.status === 409) {
        setActionError(CONFLICT_MESSAGE)
        reload()
      } else {
        setActionError(translateApiError(err))
      }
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
        <PageHeader title="Hồ sơ thẩm định" backTo="/verifier/pending" backLabel="Hồ sơ chờ thẩm định" />
        <DataTable columns={[]} error={error} onRetry={() => { setLoading(true); reload() }} />
      </div>
    )
  }

  const c = data
  const group = legalGroupForStatus(c.status)
  const reviews = [...(c.reviews ?? [])].sort((a, b) => b.round - a.round)
  const currentReview = reviews[0]
  const cfg = action ? DECISIONS[action] : null

  const infoRows = [
    ['Kho', c.vaultName],
    ['Chủ sở hữu', c.ownerName],
    ['Người thi hành', c.executorName ?? '—'],
    ['Vòng thẩm định', c.currentRound],
    ['Ngày tạo', formatDateTime(c.initiatedAt)],
    c.submittedAt && ['Gửi thẩm định', formatDateTime(c.submittedAt)],
    c.releasedAt && ['Mở bàn giao', formatDateTime(c.releasedAt)],
    c.completedAt && ['Hoàn tất', formatDateTime(c.completedAt)],
    c.cancelledAt && ['Hủy lúc', formatDateTime(c.cancelledAt)],
  ].filter(Boolean)

  const actions = c.canDecide ? (
    <div className="ex-action-bar">
      <button
        type="button"
        className="av-btn is-sm"
        onClick={() => open('approve')}
        disabled={!(c.documents ?? []).length}
        title={(c.documents ?? []).length ? undefined : 'Hồ sơ chưa có chứng cứ nên chưa duyệt được'}
      >
        <CheckCircle2 size={16} aria-hidden="true" /> Duyệt
      </button>
      <button type="button" className="av-ghost-btn is-sm" onClick={() => open('requestInfo')}>
        <FileQuestion size={16} aria-hidden="true" /> Yêu cầu bổ sung
      </button>
      <button type="button" className="av-ghost-btn is-sm" onClick={() => open('reject')}>
        <XCircle size={16} aria-hidden="true" /> Từ chối
      </button>
    </div>
  ) : null

  return (
    <div className="ex-page">
      <PageHeader
        title={`Hồ sơ ${c.caseNumber}`}
        subtitle={`Kho "${c.vaultName}" của ${c.ownerName}`}
        backTo={`/verifier/${group}`}
        backLabel={BACK_LABELS[group]}
        badge={<StatusBadge {...caseStatusMeta(c.status)} />}
        actions={actions}
      />
      <Alert variant="success">{notice}</Alert>
      {error && <Alert>{error}</Alert>}
      {c.canDecide && currentReview?.submissionNote && (
        <Alert variant="mock"><strong>Ghi chú của người thi hành:</strong> {currentReview.submissionNote}</Alert>
      )}
      {c.cancelReason && <Alert variant="mock">Lý do hủy: {c.cancelReason}</Alert>}

      <div className="ex-detail-grid">
        <div className="ex-stack">
          <section className="av-panel" aria-labelledby="lg-info-title">
            <h2 id="lg-info-title" className="ex-panel-title">Thông tin hồ sơ</h2>
            <dl className="ex-kv">
              {infoRows.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            {c.vaultDescription && (
              <>
                <div className="av-divider" />
                <p className="mb-0 av-muted">{c.vaultDescription}</p>
              </>
            )}
          </section>

          <LegalDocumentsPanel caseId={c.caseId} documents={c.documents ?? []} />
          <CaseAssetsPanel assets={c.assets ?? []} />
        </div>

        <div className="ex-stack">
          <section className="av-panel" aria-labelledby="lg-review-title">
            <h2 id="lg-review-title" className="ex-panel-title">Các vòng thẩm định</h2>
            {reviews.length === 0 ? (
              <p className="av-muted mb-0">Chưa có vòng thẩm định nào.</p>
            ) : (
              <ul className="list-unstyled mb-0 d-flex flex-column gap-3">
                {reviews.map((r) => (
                  <li key={r.verificationId}>
                    <div className="d-flex justify-content-between gap-2 flex-wrap">
                      <strong>Lần {r.round}</strong>
                      <StatusBadge {...reviewStatusMeta(r.status)} />
                    </div>
                    <div className="av-muted fs-14">
                      {r.verifierName && `${r.verifierName} · `}Gửi {formatDateTime(r.submittedAt)}
                      {r.reviewedAt && ` · Xử lý ${formatDateTime(r.reviewedAt)}`}
                    </div>
                    {r.submissionNote && <div className="fs-14 mt-1">Ghi chú gửi: {r.submissionNote}</div>}
                    {r.comment && <div className="fs-14 mt-1">Nhận xét: {r.comment}</div>}
                    {r.signature && (
                      <div className="lg-signed mt-1">
                        <ShieldCheck size={14} aria-hidden="true" /> Đã ký số {r.signature.algorithm} · {formatDateTime(r.signature.signedAt)}
                      </div>
                    )}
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
        title="Trao đổi với người thi hành"
        downloadAttachment={(documentId) => legalApi.downloadCaseDocument(c.caseId, documentId)}
      />

      {cfg && (
        <ReasonModal
          key={action}
          show
          onHide={close}
          onSubmit={decide}
          title={cfg.title}
          subtitle={`Hồ sơ ${c.caseNumber} — ${cfg.subtitle}`}
          label={cfg.label}
          placeholder={cfg.placeholder}
          confirmLabel={cfg.confirmLabel}
          variant={cfg.variant}
          maxLength={DECISION_COMMENT_MAX}
          validate={(v) => validateDecisionComment(v, { required: cfg.required })}
          error={actionError}
          loading={busy}
        />
      )}
    </div>
  )
}
