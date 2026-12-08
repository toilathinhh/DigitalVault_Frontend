import { useCallback, useEffect, useMemo, useState } from 'react'
import { History, RotateCcw, Search } from 'lucide-react'
import { accountApi } from '../../callapi/accountApi'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import DataTable from '../common/DataTable'
import StatusBadge from '../common/StatusBadge'

const PAGE_SIZE = 15

function outcomeMeta(outcome) {
  const key = String(outcome || '').toLowerCase()
  if (key === 'success' || key === 'ok' || key === 'succeeded') {
    return { tone: 'success', label: 'Thành công' }
  }
  if (key === 'failed' || key === 'denied' || key === 'error' || key === 'blocked') {
    return { tone: 'danger', label: 'Thất bại' }
  }
  if (key === 'warning' || key === 'pending') {
    return { tone: 'warning', label: 'Cảnh báo' }
  }
  return { tone: 'neutral', label: outcome || 'Ghi nhận' }
}

/**
 * Nhật ký hoạt động cá nhân dùng chung cho mọi vai trò (AUDIT-01):
 * Gọi `GET /api/v1/me/activity` có phân trang, chỉ hiển thị log của chính tài khoản đăng nhập.
 */
export default function PersonalActivitySection() {
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [data, setData] = useState({ items: [], totalCount: 0, page: 1, pageSize: PAGE_SIZE })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [keyword, setKeyword] = useState('')

  const triggerReload = useCallback((nextPage = page) => {
    setLoading(true)
    setError('')
    setPage(nextPage)
    setReloadKey((k) => k + 1)
  }, [page])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    accountApi
      .getMyActivity({ page, pageSize: PAGE_SIZE }, controller.signal)
      .then((result) => {
        if (!active) return
        setData(result)
        setError('')
      })
      .catch((err) => {
        if (!active || err?.code === 'ERR_CANCELED') return
        setError(translateApiError(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [page, reloadKey])

  const filteredRows = useMemo(() => {
    const q = keyword.trim().toLocaleLowerCase('vi-VN')
    if (!q) return data.items
    return data.items.filter((row) =>
      `${row.action || ''} ${row.resourceName || ''} ${row.ipAddress || ''}`
        .toLocaleLowerCase('vi-VN')
        .includes(q),
    )
  }, [data.items, keyword])

  const columns = useMemo(() => [
    {
      key: 'occurredAt',
      label: 'Thời gian',
      render: (row) => <span className="av-mono fs-13">{formatDateTime(row.occurredAt)}</span>,
    },
    {
      key: 'action',
      label: 'Hành động',
      render: (row) => <strong>{row.action}</strong>,
    },
    {
      key: 'resourceName',
      label: 'Đối tượng',
      render: (row) => <span className="av-muted">{row.resourceName || 'Tài khoản cá nhân'}</span>,
    },
    {
      key: 'ipAddress',
      label: 'Địa chỉ IP',
      render: (row) => <span className="av-mono fs-13 av-muted">{row.ipAddress || '—'}</span>,
    },
    {
      key: 'outcome',
      label: 'Kết quả',
      render: (row) => {
        const meta = outcomeMeta(row.outcome)
        return <StatusBadge tone={meta.tone} label={meta.label} />
      },
    },
  ], [])

  return (
    <section aria-label="Nhật ký hoạt động cá nhân">
      <div className="av-toolbar">
        <div className="av-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="av-input"
            aria-label="Tìm trong nhật ký hoạt động"
            placeholder="Tìm theo hành động, đối tượng hoặc IP..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        <div className="av-toolbar-controls">
          <button
            type="button"
            className="av-ghost-btn is-sm"
            disabled={loading}
            onClick={() => triggerReload(page)}
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={filteredRows}
        rowKey="id"
        loading={loading}
        error={error}
        onRetry={() => triggerReload(page)}
        emptyIcon={History}
        emptyTitle={keyword.trim() ? 'Không tìm thấy hoạt động phù hợp' : 'Chưa có hoạt động nào được ghi nhận'}
        emptyDescription={
          keyword.trim()
            ? 'Thử xóa từ khóa lọc hoặc chuyển trang khác để xem thêm.'
            : 'Các thao tác đăng nhập, cập nhật bảo mật và tương tác tài khoản của bạn sẽ xuất hiện tại đây.'
        }
        caption="Nhật ký hoạt động của tài khoản đang đăng nhập"
        pagination={
          keyword.trim()
            ? undefined
            : {
                page: data.page,
                pageSize: data.pageSize,
                total: data.totalCount,
                onPageChange: (next) => triggerReload(next),
              }
        }
      />

      <p className="av-hint mt-3 mb-0">
        Nhật ký chỉ hiển thị hoạt động của chính tài khoản đang đăng nhập và không thể chỉnh sửa hoặc xóa.
      </p>
    </section>
  )
}
