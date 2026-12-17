import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, History, RotateCcw, Search, CheckCircle2, ShieldX } from 'lucide-react'
import { getAuditLog, listAuditLogs } from '../../callapi/adminMonitoringApi'
import Alert from '../../components/common/Alert'
import AvModal from '../../components/common/AvModal'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { auditActionLabel, auditTarget } from '../../utils/auditLabels'
import '../../styles/enhance.css'
import '../../styles/executor.css'
import '../../styles/admin.css'
import '../../styles/adminMonitoring.css'

const PAGE_SIZE = 20

const EMPTY_FILTERS = {
  actorUserId: '',
  action: '',
  entityType: '',
  entityId: '',
  outcome: '',
  from: '',
  to: '',
}

function outcomeBadge(result) {
  const key = String(result || '').toLowerCase()
  if (['success', 'ok', 'succeeded'].includes(key)) {
    return <StatusBadge tone="success" label="Thành công" />
  }
  if (['denied', 'blocked', 'rejected'].includes(key)) {
    return <StatusBadge tone="warning" label="Bị từ chối" />
  }
  if (['failure', 'failed', 'error'].includes(key)) {
    return <StatusBadge tone="danger" label="Thất bại" />
  }
  return <StatusBadge tone="neutral" label={result || 'Ghi nhận'} />
}

/** Hành động: tên tiếng Việt, kèm mã gốc nhỏ bên dưới (cần khi tra lỗi / lọc). Mã chưa có tên thì chỉ hiện mã. */
function ActionCell({ code }) {
  const label = auditActionLabel(code)
  if (label === code) return <span className="av-mono fs-13 fw-semibold">{code}</span>
  return (<><div className="fw-semibold">{label}</div><div className="av-mono fs-13 av-muted">{code}</div></>)
}

// BE trả `entityName` (có thể null nếu hành động không gắn bản ghi hoặc bản ghi đã bị xóa) → ưu tiên tên.
function formatTarget(row) {
  return auditTarget(row) ?? 'Hệ thống'
}

function toBoundaryIso(dateStr, endOfDay = false) {
  if (!dateStr) return undefined
  return endOfDay ? `${dateStr}T23:59:59.999Z` : `${dateStr}T00:00:00.000Z`
}

/** /admin/audit-logs — Nhật ký kiểm toán hệ thống (GET /admin/audit-logs, GET /admin/audit-logs/{id}). */
export default function AdminAuditLogsPage() {
  const [draft, setDraft] = useState(EMPTY_FILTERS)
  const [applied, setApplied] = useState(EMPTY_FILTERS)
  const [filterError, setFilterError] = useState('')
  const [page, setPage] = useState(1)
  const [reloadTick, setReloadTick] = useState(0)

  const requestKey = `${JSON.stringify(applied)}|${page}|${reloadTick}`
  const [loadState, setLoadState] = useState({ key: '', data: null, error: '' })

  const [selectedId, setSelectedId] = useState(null)
  const [detailTick, setDetailTick] = useState(0)
  const detailKey = selectedId != null ? `${selectedId}|${detailTick}` : ''
  const [detailState, setDetailState] = useState({ key: '', item: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    listAuditLogs(
      {
        actorUserId: applied.actorUserId,
        action: applied.action,
        entityType: applied.entityType,
        entityId: applied.entityId,
        outcome: applied.outcome,
        from: toBoundaryIso(applied.from, false),
        to: toBoundaryIso(applied.to, true),
        page,
        pageSize: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        if (!active) return
        setLoadState({ key: requestKey, data: res, error: '' })
      })
      .catch((err) => {
        if (!active || err?.code === 'ERR_CANCELED') return
        setLoadState({ key: requestKey, data: null, error: translateApiError(err) })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [applied, page, reloadTick, requestKey])

  useEffect(() => {
    if (selectedId == null) return undefined
    const controller = new AbortController()
    let active = true
    getAuditLog(selectedId, controller.signal)
      .then((item) => {
        if (!active) return
        setDetailState({ key: detailKey, item, error: '' })
      })
      .catch((err) => {
        if (!active || err?.code === 'ERR_CANCELED') return
        setDetailState({ key: detailKey, item: null, error: translateApiError(err) })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [selectedId, detailTick, detailKey])

  const loading = loadState.key !== requestKey
  const error = loadState.key === requestKey ? loadState.error : ''
  const data = loadState.key === requestKey ? loadState.data : null
  const rows = data?.items ?? []

  const detailLoading = selectedId != null && detailState.key !== detailKey
  const detailError = selectedId != null && detailState.key === detailKey ? detailState.error : ''
  const detailItem = selectedId != null && detailState.key === detailKey ? detailState.item : null

  const refresh = () => setReloadTick((t) => t + 1)

  const hasAppliedFilters = Object.values(applied).some(Boolean)

  const handleApplyFilters = (e) => {
    e.preventDefault()
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
      return
    }
    setFilterError('')
    setApplied({ ...draft })
    setPage(1)
  }

  const handleResetFilters = () => {
    setFilterError('')
    setDraft(EMPTY_FILTERS)
    setApplied(EMPTY_FILTERS)
    setPage(1)
  }

  const openDetail = (row) => {
    setSelectedId(row.logId)
  }

  // Gộp IP vào cột người thực hiện và đối tượng vào cột hành động để bảng vừa khung, không cắt cột cuối.
  const columns = useMemo(
    () => [
      {
        key: 'action',
        label: 'Hành động',
        render: (row) => {
          const ok = row.result === 'Success'
          const Icon = ok ? CheckCircle2 : ShieldX
          return (
            <div className="en-row">
              <span className={`en-tile ${ok ? 'en-tone-green' : 'en-tone-red'}`} aria-hidden="true"><Icon size={19} /></span>
              <div>
                <ActionCell code={row.action} />
                <div className="av-muted fs-13">{formatTarget(row)}</div>
              </div>
            </div>
          )
        },
      },
      {
        key: 'actor',
        label: 'Người thực hiện',
        render: (row) => (
          <div>
            <div className="fw-semibold">
              {row.actorName || (row.actorUserId != null ? `Người dùng #${row.actorUserId}` : 'Hệ thống')}
            </div>
            {row.actorEmail && <div className="av-muted fs-13">{row.actorEmail}</div>}
            <div className="av-mono fs-13 av-muted">{row.ipAddress || '—'}</div>
          </div>
        ),
      },
      {
        key: 'timestamp',
        label: 'Thời gian',
        render: (row) => <span className="fs-13">{formatDateTime(row.timestamp)}</span>,
      },
      {
        key: 'result',
        label: 'Kết quả',
        render: (row) => outcomeBadge(row.result),
      },
      {
        key: 'actions',
        label: <span className="visually-hidden">Chi tiết</span>,
        render: (row) => (
          <button
            type="button"
            className="av-ghost-btn is-sm"
            aria-label="Xem"
            title="Xem chi tiết"
            onClick={(e) => {
              e.stopPropagation()
              openDetail(row)
            }}
          >
            <Eye size={17} aria-hidden="true" />
          </button>
        ),
      },
    ],
    [],
  )

  return (
    <div className="ex-page">
      <PageHeader
        title="Nhật ký kiểm toán"
        subtitle="Tra cứu lịch sử thao tác trên toàn hệ thống theo người thực hiện, hành động, đối tượng, kết quả và thời gian."
        actions={(
          <>
            <Link to="/admin/security-alerts" className="av-ghost-btn is-sm text-decoration-none">
              Cảnh báo bảo mật
            </Link>
            <button type="button" className="av-ghost-btn is-sm" onClick={refresh}>
              <RotateCcw size={16} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          </>
        )}
      />

      <form className="adm-filter-panel" onSubmit={handleApplyFilters} aria-label="Bộ lọc nhật ký kiểm toán">
        {filterError && <Alert variant="error">{filterError}</Alert>}
        <div className="adm-filter-grid">
          <div className="av-field">
            <label className="av-label" htmlFor="audit-actor-id">Mã người thực hiện (ID)</label>
            <input
              id="audit-actor-id"
              type="number"
              min={1}
              className="av-input"
              placeholder="Ví dụ: 1"
              value={draft.actorUserId}
              onChange={(e) => setDraft((d) => ({ ...d, actorUserId: e.target.value }))}
            />
          </div>

          <div className="av-field">
            <label className="av-label" htmlFor="audit-action">Hành động</label>
            <input
              id="audit-action"
              type="text"
              className="av-input"
              placeholder="Ví dụ: LOGIN_FAILED, LOCK_USER"
              value={draft.action}
              onChange={(e) => setDraft((d) => ({ ...d, action: e.target.value }))}
            />
          </div>

          <div className="av-field">
            <label className="av-label" htmlFor="audit-entity-type">Loại đối tượng</label>
            <input
              id="audit-entity-type"
              type="text"
              className="av-input"
              placeholder="Ví dụ: User, Vault, HandoverCase"
              value={draft.entityType}
              onChange={(e) => setDraft((d) => ({ ...d, entityType: e.target.value }))}
            />
          </div>

          <div className="av-field">
            <label className="av-label" htmlFor="audit-entity-id">Mã đối tượng</label>
            <input
              id="audit-entity-id"
              type="number"
              min={1}
              className="av-input"
              placeholder="Ví dụ: 12"
              value={draft.entityId}
              onChange={(e) => setDraft((d) => ({ ...d, entityId: e.target.value }))}
            />
          </div>

          <div className="av-field">
            <label className="av-label" htmlFor="audit-outcome">Kết quả</label>
            <select
              id="audit-outcome"
              className="av-input"
              value={draft.outcome}
              onChange={(e) => setDraft((d) => ({ ...d, outcome: e.target.value }))}
            >
              <option value="">Tất cả kết quả</option>
              <option value="Success">Thành công</option>
              <option value="Failure">Thất bại</option>
              <option value="Denied">Bị từ chối</option>
            </select>
          </div>

          <div className="av-field">
            <label className="av-label" htmlFor="audit-from">Từ ngày</label>
            <input
              id="audit-from"
              type="date"
              className="av-input"
              value={draft.from}
              onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
            />
          </div>

          <div className="av-field">
            <label className="av-label" htmlFor="audit-to">Đến ngày</label>
            <input
              id="audit-to"
              type="date"
              className="av-input"
              value={draft.to}
              onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
            />
          </div>
        </div>

        <div className="adm-filter-actions">
          {(hasAppliedFilters || Object.values(draft).some(Boolean)) && (
            <button type="button" className="av-ghost-btn is-sm" onClick={handleResetFilters}>
              Xóa bộ lọc
            </button>
          )}
          <button type="submit" className="av-btn is-sm">
            <Search size={15} aria-hidden="true" />
            <span>Áp dụng bộ lọc</span>
          </button>
        </div>
      </form>

      <div className="en-audit">
      <DataTable
        columns={columns}
        rows={rows}
        rowKey="logId"
        loading={loading}
        error={error}
        onRetry={refresh}
        onRowClick={openDetail}
        emptyIcon={History}
        emptyTitle="Không tìm thấy bản ghi kiểm toán"
        emptyDescription={
          hasAppliedFilters
            ? 'Không có bản ghi nào khớp với bộ lọc hiện tại. Thử điều chỉnh lại điều kiện tìm kiếm.'
            : 'Hệ thống chưa ghi nhận nhật ký kiểm toán nào.'
        }
        caption="Danh sách nhật ký kiểm toán hệ thống"
        pagination={
          data
            ? {
                page: data.page || page,
                pageSize: data.pageSize || PAGE_SIZE,
                total: data.totalCount ?? rows.length,
                onPageChange: (next) => setPage(next),
              }
            : undefined
        }
      />
      </div>

      <AvModal
        show={selectedId != null}
        onHide={() => setSelectedId(null)}
        title={selectedId != null ? `Chi tiết nhật ký #${selectedId}` : 'Chi tiết nhật ký'}
        size="lg"
        footer={(
          <button type="button" className="av-ghost-btn is-sm" onClick={() => setSelectedId(null)}>
            Đóng
          </button>
        )}
      >
        {detailLoading ? (
          <div className="av-skeleton px-0" aria-busy="true" aria-label="Đang tải chi tiết bản ghi">
            <div className="av-skeleton-line" style={{ width: '50%' }} />
            <div className="av-skeleton-line" />
            <div className="av-skeleton-line" />
          </div>
        ) : detailError ? (
          <div>
            <Alert variant="error">{detailError}</Alert>
            <div className="d-flex justify-content-end">
              <button type="button" className="av-ghost-btn is-sm" onClick={() => setDetailTick((t) => t + 1)}>
                <RotateCcw size={15} aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          </div>
        ) : detailItem && (
          <div className="adm-kv-grid mb-0">
            <div className="adm-kv-item">
              <span className="adm-kv-label">Mã bản ghi</span>
              <span className="adm-kv-value av-mono">#{detailItem.logId}</span>
            </div>
            <div className="adm-kv-item">
              <span className="adm-kv-label">Thời điểm</span>
              <span className="adm-kv-value">{formatDateTime(detailItem.timestamp)}</span>
            </div>
            <div className="adm-kv-item">
              <span className="adm-kv-label">Hành động</span>
              <span className="adm-kv-value"><ActionCell code={detailItem.action} /></span>
            </div>
            <div className="adm-kv-item">
              <span className="adm-kv-label">Kết quả</span>
              <span className="adm-kv-value">{outcomeBadge(detailItem.result)}</span>
            </div>
            <div className="adm-kv-item">
              <span className="adm-kv-label">Người thực hiện</span>
              <span className="adm-kv-value">
                {detailItem.actorName || (detailItem.actorUserId != null ? `Người dùng #${detailItem.actorUserId}` : 'Hệ thống')}
              </span>
            </div>
            <div className="adm-kv-item">
              <span className="adm-kv-label">Email / ID người dùng</span>
              <span className="adm-kv-value">
                {detailItem.actorEmail || '—'}
                {detailItem.actorUserId != null ? ` (ID: ${detailItem.actorUserId})` : ''}
              </span>
            </div>
            <div className="adm-kv-item">
              <span className="adm-kv-label">Đối tượng tác động</span>
              <span className="adm-kv-value">{formatTarget(detailItem)}</span>
            </div>
            <div className="adm-kv-item">
              <span className="adm-kv-label">Địa chỉ IP</span>
              <span className="adm-kv-value av-mono">{detailItem.ipAddress || 'Chưa ghi nhận'}</span>
            </div>
            {detailItem.details && (
              <div className="adm-kv-item">
                <span className="adm-kv-label">Chi tiết</span>
                <span className="adm-kv-value av-mono" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{detailItem.details}</span>
              </div>
            )}
          </div>
        )}
      </AvModal>
    </div>
  )
}
