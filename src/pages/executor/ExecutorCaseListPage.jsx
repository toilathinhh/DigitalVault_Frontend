import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FolderOpen, RotateCcw, Search } from 'lucide-react'
import * as executorApi from '../../callapi/executorApi'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { CASE_GROUPS, caseStatusMeta } from '../../utils/handoverStatus'
import '../../styles/executor.css'

const PAGE_SIZE = 10

/** Cấu hình từng mục menu: tiêu đề, mô tả, cột ngày hiển thị. */
const GROUP_CONFIG = {
  pending: {
    title: 'Chờ thẩm định',
    subtitle: 'Hồ sơ đã gửi người thẩm định, hoặc bị trả về cần bạn bổ sung.',
    dateLabel: 'Ngày gửi',
    date: (c) => c.submittedAt ?? c.initiatedAt,
    empty: 'Chưa có hồ sơ nào đang thẩm định',
  },
  approved: {
    title: 'Pháp lý đã duyệt',
    subtitle: 'Hồ sơ đã được người thẩm định duyệt. Mở hồ sơ và bấm "Bắt đầu bàn giao".',
    dateLabel: 'Ngày gửi',
    date: (c) => c.releasedAt ?? c.submittedAt ?? c.initiatedAt,
    empty: 'Chưa có hồ sơ nào được duyệt',
  },
  'in-progress': {
    title: 'Đang bàn giao',
    subtitle: 'Hồ sơ đang trong quá trình bàn giao tài sản cho người thụ hưởng.',
    dateLabel: 'Mở bàn giao',
    date: (c) => c.releasedAt ?? c.submittedAt ?? c.initiatedAt,
    empty: 'Không có hồ sơ nào đang bàn giao',
  },
  history: {
    title: 'Lịch sử hoàn tất',
    subtitle: 'Hồ sơ đã hoàn tất, bị hủy hoặc bạn đã từ chối tiếp nhận.',
    dateLabel: 'Kết thúc',
    date: (c) => c.completedAt ?? c.cancelledAt ?? c.declinedAt ?? c.initiatedAt,
    empty: 'Chưa có hồ sơ nào kết thúc',
  },
}

const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Danh sách hồ sơ theo nhóm trạng thái (`pending` | `approved` | `in-progress` | `history`). */
export default function ExecutorCaseListPage({ group }) {
  const navigate = useNavigate()
  const config = GROUP_CONFIG[group]
  const statuses = CASE_GROUPS[group]
  const [cases, setCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [shownGroup, setShownGroup] = useState(group)

  // Đổi mục menu (cùng component) → xoá bộ lọc cũ ngay khi render, không chờ effect.
  if (group !== shownGroup) {
    setShownGroup(group)
    setSearch('')
    setStatusFilter('all')
    setPage(1)
    setLoading(true)
  }

  useEffect(() => {
    let cancelled = false
    executorApi.listCasesByStatuses(statuses)
      .then((list) => {
        if (cancelled) return
        setCases(list)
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
  }, [statuses, reloadTick])

  const filtered = useMemo(() => {
    const q = normalize(search.trim())
    return cases.filter((c) => (statusFilter === 'all' || c.status === statusFilter)
      && (!q || [c.caseNumber, c.vaultName, c.ownerName].some((v) => normalize(v).includes(q))))
  }, [cases, search, statusFilter])

  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const reload = () => {
    setLoading(true)
    setReloadTick((t) => t + 1)
  }

  const columns = [
    { key: 'caseNumber', label: 'Mã hồ sơ', render: (c) => <strong className="av-mono">{c.caseNumber}</strong> },
    { key: 'vaultName', label: 'Kho', render: (c) => (<><div>{c.vaultName}</div><div className="av-muted fs-14">{c.ownerName}</div></>) },
    { key: 'status', label: 'Trạng thái', render: (c) => <StatusBadge {...caseStatusMeta(c.status)} /> },
    { key: 'date', label: config.dateLabel, render: (c) => formatDateTime(config.date(c)) },
  ]

  return (
    <div className="ex-page">
      <PageHeader
        title={config.title}
        subtitle={config.subtitle}
        actions={(
          <button type="button" className="av-ghost-btn is-sm" onClick={reload} disabled={loading}>
            <RotateCcw size={16} aria-hidden="true" /> Làm mới
          </button>
        )}
      />

      <div className="av-toolbar">
        <div className="av-filter-tabs" role="tablist" aria-label="Lọc theo trạng thái">
          {['all', ...statuses].map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={statusFilter === s}
              className={`av-filter-tab ${statusFilter === s ? 'is-active' : ''}`.trim()}
              onClick={() => {
                setStatusFilter(s)
                setPage(1)
              }}
            >
              {s === 'all' ? 'Tất cả' : caseStatusMeta(s).label} ({s === 'all' ? cases.length : cases.filter((c) => c.status === s).length})
            </button>
          ))}
        </div>
        <div className="av-toolbar-controls">
          <div className="av-search-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="av-input"
              aria-label="Tìm hồ sơ"
              placeholder="Tìm mã hồ sơ, kho, chủ sở hữu..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        rowKey="caseId"
        loading={loading}
        error={error}
        onRetry={reload}
        emptyIcon={FolderOpen}
        emptyTitle={search || statusFilter !== 'all' ? 'Không tìm thấy hồ sơ phù hợp' : config.empty}
        onRowClick={(c) => navigate(`/executor/cases/${c.caseId}`)}
        pagination={{ page, pageSize: PAGE_SIZE, total: filtered.length, onPageChange: setPage }}
        caption={config.title}
      />
    </div>
  )
}
