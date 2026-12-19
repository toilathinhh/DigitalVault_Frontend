import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Building2, FilePlus2, FolderOpen, RotateCcw } from 'lucide-react'
import * as executorApi from '../../callapi/executorApi'
import Alert from '../../components/common/Alert'
import ConfirmModal from '../../components/common/ConfirmModal'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import ReasonModal from '../../components/executor/ReasonModal'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import {
  CASE_GROUPS, DECLINE_REASON_MAX, assignmentStatusMeta, canCreateCaseFromAssignment, canRespondToAssignment,
  canRespondToCase, caseStatusMeta, validateDeclineReason,
} from '../../utils/handoverStatus'
import '../../styles/executor.css'

const ASSIGNMENT_TABS = [
  { key: 'pending', label: 'Cần phản hồi', match: (s) => s === 'Pending' },
  { key: 'active', label: 'Đang phụ trách', match: (s) => s === 'Active' },
  { key: 'ended', label: 'Đã kết thúc', match: (s) => s !== 'Pending' && s !== 'Active' },
]

/** Tab mở sẵn: tab đầu tiên có dữ liệu (Cần phản hồi → Đang phụ trách → Đã kết thúc). */
function firstNonEmptyTab(list) {
  return ASSIGNMENT_TABS.find((t) => list.some((a) => t.match(a.status)))?.key ?? 'pending'
}

/** /executor/orders — kho được phân công + hồ sơ cần tiếp nhận/đang soạn. */
export default function ExecutorOrdersPage() {
  const navigate = useNavigate()
  const [assignments, setAssignments] = useState([])
  const [cases, setCases] = useState([])
  const [allCases, setAllCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  // null = chưa chọn → tự mở tab đầu tiên có dữ liệu; đã chọn (người dùng/thao tác) thì giữ nguyên khi tải lại.
  const [chosenTab, setChosenTab] = useState(null)
  const [notice, setNotice] = useState('')
  // action: { type: 'acceptAssignment' | 'declineAssignment' | 'createCase' | 'acceptCase' | 'declineCase', item }
  const [action, setAction] = useState(null)
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      executorApi.listAssignments({ page: 1, pageSize: 100 }),
      executorApi.listCasesByStatuses(CASE_GROUPS.orders),
      executorApi.listCases({ page: 1, pageSize: 100 }),
    ])
      .then(([assignmentPage, caseList, everyCase]) => {
        if (cancelled) return
        setAssignments(assignmentPage?.items ?? [])
        setCases(caseList)
        setAllCases(everyCase?.items ?? [])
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
  }, [reloadTick])

  const reload = () => {
    setLoading(true)
    setReloadTick((t) => t + 1)
  }

  const open = (type, item) => {
    setActionError('')
    setAction({ type, item })
  }
  const close = () => {
    if (!busy) setAction(null)
  }

  /** Chạy thao tác; onDone nhận kết quả API để quyết định tải lại hay chuyển trang. */
  const run = async (fn, onDone) => {
    setBusy(true)
    setActionError('')
    try {
      const result = await fn()
      setAction(null)
      onDone(result)
    } catch (err) {
      setActionError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const item = action?.item
  const confirmByType = {
    acceptAssignment: {
      title: 'Nhận phụ trách kho',
      message: `Bạn đồng ý làm người thi hành cho "${item?.vaultName}" của ${item?.ownerName}?`,
      confirmLabel: 'Chấp nhận',
      onConfirm: () => run(() => executorApi.acceptAssignment(item.assignmentId), () => {
        setNotice(`Đã nhận phụ trách kho "${item.vaultName}".`)
        setChosenTab('active')
        reload()
      }),
    },
    createCase: {
      title: 'Tạo hồ sơ bàn giao',
      message: `Tạo hồ sơ bàn giao cho kho "${item?.vaultName}". Hồ sơ mới ở trạng thái Bản nháp để bạn nộp giấy tờ trước khi gửi thẩm định.`,
      confirmLabel: 'Tạo hồ sơ',
      onConfirm: () => run(() => executorApi.createCaseFromAssignment(item.assignmentId), (created) => navigate(`/executor/cases/${created.caseId}`)),
    },
    acceptCase: {
      title: 'Tiếp nhận hồ sơ',
      message: `Tiếp nhận hồ sơ ${item?.caseNumber} (kho "${item?.vaultName}"). Sau khi tiếp nhận, bạn nộp giấy tờ và gửi thẩm định.`,
      confirmLabel: 'Tiếp nhận',
      onConfirm: () => run(() => executorApi.acceptCase(item.caseId), () => navigate(`/executor/cases/${item.caseId}`)),
    },
  }
  const confirm = confirmByType[action?.type]

  const declineByType = {
    declineAssignment: {
      title: 'Từ chối phụ trách kho',
      subtitle: `Kho "${item?.vaultName}" — chủ sở hữu sẽ thấy lý do và chọn người khác.`,
      submit: (reason) => run(() => executorApi.declineAssignment(item.assignmentId, reason), () => {
        setNotice(`Đã từ chối phụ trách kho "${item.vaultName}".`)
        reload()
      }),
    },
    declineCase: {
      title: 'Từ chối tiếp nhận hồ sơ',
      subtitle: `Hồ sơ ${item?.caseNumber} — chủ sở hữu sẽ thấy lý do.`,
      submit: (reason) => run(() => executorApi.declineCase(item.caseId, reason), () => {
        setNotice(`Đã từ chối hồ sơ ${item.caseNumber}.`)
        reload()
      }),
    },
  }
  const decline = declineByType[action?.type]

  const tab = chosenTab ?? firstNonEmptyTab(assignments)
  const currentTab = ASSIGNMENT_TABS.find((t) => t.key === tab)
  const shownAssignments = assignments.filter((a) => currentTab.match(a.status))
  const count = (match) => assignments.filter((a) => match(a.status)).length

  const caseColumns = [
    { key: 'caseNumber', label: 'Mã hồ sơ', render: (c) => <strong className="av-mono">{c.caseNumber}</strong> },
    { key: 'vaultName', label: 'Kho', render: (c) => (<><div>{c.vaultName}</div><div className="av-muted fs-14">{c.ownerName}</div></>) },
    { key: 'status', label: 'Trạng thái', render: (c) => <StatusBadge {...caseStatusMeta(c.status)} /> },
    {
      key: 'deadline',
      label: 'Hạn / ngày tạo',
      render: (c) => (c.executorAcceptDeadline
        ? <span className="ex-deadline">Hạn tiếp nhận {formatDateTime(c.executorAcceptDeadline)}</span>
        : formatDateTime(c.initiatedAt)),
    },
    {
      key: 'actions',
      label: <span className="visually-hidden">Thao tác</span>,
      render: (c) => (canRespondToCase(c.status) ? (
        <div className="ex-action-bar" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="presentation">
          <button type="button" className="av-btn is-sm" onClick={() => open('acceptCase', c)}>Tiếp nhận</button>
          <button type="button" className="av-ghost-btn is-sm" onClick={() => open('declineCase', c)}>Từ chối</button>
        </div>
      ) : <span className="av-link-btn fs-14">Mở hồ sơ</span>),
    },
  ]

  return (
    <div className="ex-page">
      <PageHeader
        title="Hồ sơ được giao"
        subtitle="Kho mà chủ sở hữu chỉ định bạn làm người thi hành, và hồ sơ bàn giao đang chờ bạn xử lý."
        actions={(
          <button type="button" className="av-ghost-btn is-sm" onClick={reload} disabled={loading}>
            <RotateCcw size={16} aria-hidden="true" /> Làm mới
          </button>
        )}
      />
      <Alert variant="success">{notice}</Alert>

      {error ? (
        <DataTable columns={[]} error={error} onRetry={reload} />
      ) : (
        <>
          <div className="av-stat-grid">
            <div className="av-stat-card">
              <span className="av-stat-label">Kho chờ bạn phản hồi</span>
              <strong className="av-stat-value">{loading ? '…' : count(ASSIGNMENT_TABS[0].match)}</strong>
              <span className="av-stat-sub">Chấp nhận hoặc từ chối phụ trách</span>
            </div>
            <div className="av-stat-card">
              <span className="av-stat-label">Kho đang phụ trách</span>
              <strong className="av-stat-value">{loading ? '…' : count(ASSIGNMENT_TABS[1].match)}</strong>
              <span className="av-stat-sub">Có thể tạo hồ sơ bàn giao</span>
            </div>
            <div className="av-stat-card">
              <span className="av-stat-label">Hồ sơ cần xử lý</span>
              <strong className="av-stat-value">{loading ? '…' : cases.length}</strong>
              <span className="av-stat-sub">Chờ tiếp nhận hoặc bản nháp</span>
            </div>
          </div>

          <section className="ex-section" aria-labelledby="ex-assign-title">
            <div className="ex-section-head">
              <div>
                <h2 id="ex-assign-title">Phân công kho</h2>
                <p>Nhận phụ trách để được tạo hồ sơ bàn giao khi cần.</p>
              </div>
              <div className="av-filter-tabs" role="tablist" aria-label="Lọc phân công kho">
                {ASSIGNMENT_TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    className={`av-filter-tab ${tab === t.key ? 'is-active' : ''}`.trim()}
                    onClick={() => setChosenTab(t.key)}
                  >
                    {t.label} ({count(t.match)})
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <DataTable columns={[]} loading />
            ) : shownAssignments.length === 0 ? (
              <DataTable
                columns={[]}
                rows={[]}
                emptyIcon={Building2}
                emptyTitle={tab === 'pending' ? 'Không có kho nào chờ bạn phản hồi' : tab === 'active' ? 'Bạn chưa phụ trách kho nào' : 'Chưa có phân công đã kết thúc'}
              />
            ) : (
              <ul className="ex-card-grid list-unstyled mb-0">
                {shownAssignments.map((a) => {
                  // Kho đã có hồ sơ chưa kết thúc → mở hồ sơ đó, không tạo thêm.
                  const openCase = allCases.find((c) => c.vaultId === a.vaultId && !CASE_GROUPS.history.includes(c.status))
                  return (
                  <li key={a.assignmentId} className="ex-card" aria-label={`Kho ${a.vaultName}`}>
                    <div className="ex-card-head">
                      <div>
                        <h3 className="ex-card-title">{a.vaultName}</h3>
                        <p className="ex-card-sub">Chủ sở hữu: {a.ownerName}</p>
                      </div>
                      <StatusBadge {...assignmentStatusMeta(a.status)} />
                    </div>
                    <ul className="ex-card-meta">
                      <li>Phân công: {formatDateTime(a.assignedAt)}</li>
                      {a.acceptDeadline && <li className="ex-deadline">Hạn phản hồi: {formatDateTime(a.acceptDeadline)}</li>}
                      {a.respondedAt && <li>Phản hồi: {formatDateTime(a.respondedAt)}</li>}
                      {a.endReason && <li>Lý do: {a.endReason}</li>}
                    </ul>
                    {(canRespondToAssignment(a.status) || canCreateCaseFromAssignment(a.status)) && (
                      <div className="ex-card-actions">
                        {canRespondToAssignment(a.status) && (
                          <>
                            <button type="button" className="av-btn is-sm" onClick={() => open('acceptAssignment', a)}>Chấp nhận</button>
                            <button type="button" className="av-ghost-btn is-sm" onClick={() => open('declineAssignment', a)}>Từ chối</button>
                          </>
                        )}
                        {canCreateCaseFromAssignment(a.status) && openCase && (
                          <Link className="av-ghost-btn is-sm" to={`/executor/cases/${openCase.caseId}`}>
                            <FolderOpen size={16} aria-hidden="true" /> Mở hồ sơ {openCase.caseNumber}
                          </Link>
                        )}
                        {canCreateCaseFromAssignment(a.status) && !openCase && (
                          <button type="button" className="av-ghost-btn is-sm" onClick={() => open('createCase', a)}>
                            <FilePlus2 size={16} aria-hidden="true" /> Tạo hồ sơ bàn giao
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="ex-section" aria-labelledby="ex-cases-title">
            <div className="ex-section-head">
              <div>
                <h2 id="ex-cases-title">Hồ sơ cần xử lý</h2>
                <p>Hồ sơ chờ bạn tiếp nhận và hồ sơ đang ở bản nháp.</p>
              </div>
            </div>
            <DataTable
              columns={caseColumns}
              rows={cases}
              rowKey="caseId"
              loading={loading}
              emptyIcon={FolderOpen}
              emptyTitle="Không có hồ sơ cần xử lý"
              emptyDescription="Hồ sơ đã gửi thẩm định nằm ở mục Chờ thẩm định."
              onRowClick={(c) => navigate(`/executor/cases/${c.caseId}`)}
              caption="Hồ sơ cần xử lý"
            />
          </section>
        </>
      )}

      <ConfirmModal
        show={Boolean(confirm)}
        onHide={close}
        onConfirm={confirm?.onConfirm}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        loading={busy}
        error={actionError}
      />
      <ReasonModal
        key={action ? `${action.type}-${item?.assignmentId ?? item?.caseId}` : 'none'}
        show={Boolean(decline)}
        onHide={close}
        onSubmit={(reason) => decline.submit(reason)}
        title={decline?.title}
        subtitle={decline?.subtitle}
        label="Lý do từ chối"
        placeholder="Ví dụ: Tôi không đủ thời gian phụ trách trong giai đoạn này."
        confirmLabel="Từ chối"
        variant="danger"
        maxLength={DECLINE_REASON_MAX}
        validate={validateDeclineReason}
        error={actionError}
        loading={busy}
      />
    </div>
  )
}
