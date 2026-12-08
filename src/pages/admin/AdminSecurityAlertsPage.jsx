import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Eye, RotateCcw, ShieldAlert } from 'lucide-react'
import { listSecurityAlerts, resolveSecurityAlert } from '../../callapi/adminMonitoringApi'
import Alert from '../../components/common/Alert'
import AvModal from '../../components/common/AvModal'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import '../../styles/executor.css'
import '../../styles/admin.css'
import '../../styles/adminMonitoring.css'

const PAGE_SIZE = 15

const RULE_LABELS = {
  BRUTE_FORCE_LOGIN: 'Đăng nhập sai nhiều lần liên tiếp',
  UNUSUAL_IP_ACCESS: 'Truy cập từ địa chỉ IP bất thường',
  RAPID_STEP_UP_FAILURE: 'Xác thực OTP bước hai thất bại nhiều lần',
  PRIVILEGE_ESCALATION_ATTEMPT: 'Cố truy cập tài nguyên ngoài phân quyền',
  UNAUTHORIZED_DOCUMENT_ACCESS: 'Truy cập tài liệu không hợp lệ',
}

const SEVERITY_META = {
  Critical: { label: 'Nghiêm trọng', tone: 'danger' },
  High: { label: 'Cao', tone: 'danger' },
  Medium: { label: 'Trung bình', tone: 'warning' },
  Low: { label: 'Thấp', tone: 'info' },
}

const ALERT_STATUS_META = {
  Open: { label: 'Chưa xử lý', tone: 'warning' },
  Resolved: { label: 'Đã xử lý', tone: 'success' },
}

function severityBadge(severity) {
  const meta = SEVERITY_META[severity] || { label: severity || 'Không rõ', tone: 'neutral' }
  return <StatusBadge tone={meta.tone} label={meta.label} />
}

function alertStatusBadge(status) {
  const meta = ALERT_STATUS_META[status] || { label: status || 'Không rõ', tone: 'neutral' }
  return <StatusBadge tone={meta.tone} label={meta.label} />
}

function ruleTitle(ruleCode) {
  return RULE_LABELS[ruleCode] || ruleCode || 'Cảnh báo hệ thống'
}

/** /admin/security-alerts — Giám sát cảnh báo bảo mật và đánh dấu đã xử lý (GET /admin/security-alerts, POST /resolve). */
export default function AdminSecurityAlertsPage() {
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [reloadTick, setReloadTick] = useState(0)

  const requestKey = `${severity}|${status}|${page}|${reloadTick}`
  const [loadState, setLoadState] = useState({ key: '', data: null, error: '' })

  const [selected, setSelected] = useState(null)
  const [note, setNote] = useState('')
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    listSecurityAlerts(
      { severity: severity || undefined, status: status || undefined, page, pageSize: PAGE_SIZE },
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
  }, [severity, status, page, reloadTick, requestKey])

  const loading = loadState.key !== requestKey
  const error = loadState.key === requestKey ? loadState.error : ''
  const data = loadState.key === requestKey ? loadState.data : null
  const rows = data?.items ?? []

  const refresh = () => setReloadTick((t) => t + 1)

  const openModal = (alert) => {
    setSelected(alert)
    setNote('')
    setResolveError('')
  }

  const handleResolve = async (e) => {
    e.preventDefault()
    if (!selected) return
    const cleanNote = note.trim()
    if (!cleanNote) {
      setResolveError('Vui lòng nhập ghi chú xử lý cảnh báo.')
      return
    }
    setResolving(true)
    setResolveError('')
    try {
      await resolveSecurityAlert(selected.alertId, { note: cleanNote })
      setNotice(`Đã đánh dấu xử lý cảnh báo #${selected.alertId}.`)
      setSelected(null)
      setNote('')
      refresh()
    } catch (err) {
      setResolveError(
        translateApiError(err, {
          ALERT_ALREADY_RESOLVED: 'Cảnh báo này đã được xử lý trước đó.',
        }),
      )
      if (err?.status === 409) refresh()
    } finally {
      setResolving(false)
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'createdAt',
        label: 'Thời gian',
        render: (row) => <span className="av-mono fs-13">{formatDateTime(row.createdAt)}</span>,
      },
      {
        key: 'ruleCode',
        label: 'Cảnh báo',
        render: (row) => (
          <div>
            <div className="fw-semibold">{ruleTitle(row.ruleCode)}</div>
            <div className="av-muted fs-13">{row.details || row.ruleCode}</div>
          </div>
        ),
      },
      {
        key: 'severity',
        label: 'Mức độ',
        render: (row) => severityBadge(row.severity),
      },
      {
        key: 'target',
        label: 'Đối tượng liên quan',
        render: (row) => (
          <div>
            <div>{row.userEmail || (row.userId ? `Người dùng #${row.userId}` : 'Hệ thống')}</div>
            {row.vaultId != null && <div className="av-muted fs-13">Kho #{row.vaultId}</div>}
          </div>
        ),
      },
      {
        key: 'status',
        label: 'Trạng thái',
        render: (row) => alertStatusBadge(row.status),
      },
      {
        key: 'actions',
        label: 'Thao tác',
        render: (row) => (
          <button
            type="button"
            className="av-ghost-btn is-sm"
            onClick={(e) => {
              e.stopPropagation()
              openModal(row)
            }}
          >
            {row.status === 'Open' ? (
              <>
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>Xử lý</span>
              </>
            ) : (
              <>
                <Eye size={15} aria-hidden="true" />
                <span>Xem chi tiết</span>
              </>
            )}
          </button>
        ),
      },
    ],
    [],
  )

  return (
    <div className="ex-page">
      <PageHeader
        title="Cảnh báo bảo mật"
        subtitle="Theo dõi các dấu hiệu truy cập bất thường theo mức độ và đánh dấu đã xử lý kèm ghi chú."
        actions={(
          <>
            <Link to="/admin/audit-logs" className="av-ghost-btn is-sm text-decoration-none">
              Xem nhật ký kiểm toán
            </Link>
            <button type="button" className="av-ghost-btn is-sm" onClick={refresh}>
              <RotateCcw size={16} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          </>
        )}
      />

      {notice && <Alert variant="success">{notice}</Alert>}

      <div className="ad-filters" role="region" aria-label="Bộ lọc cảnh báo bảo mật">
        <select
          className="av-input"
          aria-label="Lọc theo mức độ"
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value)
            setPage(1)
          }}
        >
          <option value="">Tất cả mức độ</option>
          <option value="Critical">Nghiêm trọng</option>
          <option value="High">Cao</option>
          <option value="Medium">Trung bình</option>
          <option value="Low">Thấp</option>
        </select>

        <select
          className="av-input"
          aria-label="Lọc theo trạng thái"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="Open">Chưa xử lý</option>
          <option value="Resolved">Đã xử lý</option>
        </select>

        {(severity || status) && (
          <button
            type="button"
            className="av-ghost-btn is-sm"
            onClick={() => {
              setSeverity('')
              setStatus('')
              setPage(1)
            }}
          >
            Xóa bộ lọc
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey="alertId"
        loading={loading}
        error={error}
        onRetry={refresh}
        onRowClick={openModal}
        emptyIcon={ShieldAlert}
        emptyTitle="Không có cảnh báo bảo mật nào"
        emptyDescription={
          severity || status
            ? 'Không có cảnh báo nào khớp với điều kiện lọc hiện tại.'
            : 'Hệ thống chưa ghi nhận cảnh báo bảo mật bất thường nào.'
        }
        caption="Danh sách cảnh báo bảo mật hệ thống"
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

      <AvModal
        show={Boolean(selected)}
        onHide={() => {
          if (resolving) return
          setSelected(null)
          setResolveError('')
        }}
        title={selected ? `Chi tiết cảnh báo #${selected.alertId}` : 'Chi tiết cảnh báo'}
        subtitle={selected ? ruleTitle(selected.ruleCode) : undefined}
        size="lg"
      >
        {selected && (
          <div>
            <div className="adm-kv-grid">
              <div className="adm-kv-item">
                <span className="adm-kv-label">Mã quy tắc</span>
                <span className="adm-kv-value av-mono">{selected.ruleCode}</span>
              </div>
              <div className="adm-kv-item">
                <span className="adm-kv-label">Mức độ</span>
                <span className="adm-kv-value">{severityBadge(selected.severity)}</span>
              </div>
              <div className="adm-kv-item">
                <span className="adm-kv-label">Trạng thái</span>
                <span className="adm-kv-value">{alertStatusBadge(selected.status)}</span>
              </div>
              <div className="adm-kv-item">
                <span className="adm-kv-label">Thời điểm ghi nhận</span>
                <span className="adm-kv-value">{formatDateTime(selected.createdAt)}</span>
              </div>
              <div className="adm-kv-item">
                <span className="adm-kv-label">Tài khoản liên quan</span>
                <span className="adm-kv-value">
                  {selected.userEmail || (selected.userId ? `Người dùng #${selected.userId}` : 'Không xác định')}
                </span>
              </div>
              <div className="adm-kv-item">
                <span className="adm-kv-label">Kho di sản liên quan</span>
                <span className="adm-kv-value">
                  {selected.vaultId != null ? `Kho #${selected.vaultId}` : 'Không áp dụng'}
                </span>
              </div>
            </div>

            <div className="mb-2 fw-semibold fs-14">Mô tả chi tiết</div>
            <div className="adm-detail-box">{selected.details || 'Không có mô tả chi tiết.'}</div>

            {selected.status === 'Open' ? (
              <form onSubmit={handleResolve} noValidate>
                <Alert variant="error">{resolveError}</Alert>
                <div className="av-field">
                  <label className="av-label" htmlFor="alert-resolve-note">
                    Ghi chú xử lý <span className="av-required">*</span>
                  </label>
                  <textarea
                    id="alert-resolve-note"
                    className="av-input"
                    rows={3}
                    maxLength={1000}
                    style={{ height: 'auto', padding: '12px 14px' }}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Nhập biện pháp đã kiểm tra/xử lý (vd: Đã xác minh chủ tài khoản và đặt lại phiên đăng nhập)"
                  />
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button
                    type="button"
                    className="av-ghost-btn is-sm"
                    disabled={resolving}
                    onClick={() => {
                      setSelected(null)
                      setResolveError('')
                    }}
                  >
                    Đóng
                  </button>
                  <button type="submit" className="av-btn is-sm" disabled={resolving}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>{resolving ? 'Đang lưu...' : 'Đánh dấu đã xử lý'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div>
                <div className="adm-kv-grid">
                  <div className="adm-kv-item">
                    <span className="adm-kv-label">Người xử lý</span>
                    <span className="adm-kv-value">
                      {selected.resolvedByName || (selected.resolvedBy ? `Quản trị viên #${selected.resolvedBy}` : 'Quản trị viên')}
                    </span>
                  </div>
                  <div className="adm-kv-item">
                    <span className="adm-kv-label">Thời điểm xử lý</span>
                    <span className="adm-kv-value">{formatDateTime(selected.resolvedAt)}</span>
                  </div>
                </div>
                <div className="mb-2 fw-semibold fs-14">Ghi chú xử lý</div>
                <div className="adm-detail-box mb-0">{selected.resolutionNote || 'Không có ghi chú.'}</div>
              </div>
            )}
          </div>
        )}
      </AvModal>
    </div>
  )
}
