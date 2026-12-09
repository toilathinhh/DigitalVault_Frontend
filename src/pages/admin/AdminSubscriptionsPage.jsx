import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Package, Search } from 'lucide-react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { SUBSCRIPTION_STATUS, dayEndIso, dayStartIso, subscriptionSourceLabel, subscriptionStatusMeta } from '../../utils/adminPayment'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import '../../styles/executor.css'
import '../../styles/admin.css'

const PAGE_SIZE = 10

/** /admin/subscriptions — danh sách đăng ký gói của Chủ sở hữu (lọc phía BE); bấm một dòng để tặng / gia hạn / hủy. */
export default function AdminSubscriptionsPage() {
  const navigate = useNavigate()
  const [filters, setFilters] = useState({ planId: '', status: '', search: '', from: '', to: '', page: 1 })
  const [text, setText] = useState('')
  const [plans, setPlans] = useState([])
  const [data, setData] = useState({ items: [], totalCount: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const update = (changes) => {
    setLoading(true)
    setFilters((f) => ({ ...f, page: 1, ...changes }))
  }

  useEffect(() => {
    const controller = new AbortController()
    adminPaymentApi.listPlans(controller.signal).then((res) => setPlans(Array.isArray(res) ? res : [])).catch(() => {})
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (text.trim() === filters.search) return undefined
    const timer = setTimeout(() => update({ search: text.trim() }), 300)
    return () => clearTimeout(timer)
  }, [text, filters.search])

  useEffect(() => {
    const controller = new AbortController()
    adminPaymentApi
      .listSubscriptions({ planId: filters.planId, status: filters.status, search: filters.search, from: dayStartIso(filters.from), to: dayEndIso(filters.to), page: filters.page, pageSize: PAGE_SIZE }, controller.signal)
      .then((res) => {
        setData({ items: res?.items ?? [], totalCount: res?.totalCount ?? 0 })
        setError('')
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(translateApiError(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [filters, reloadTick])

  const reload = () => {
    setLoading(true)
    setReloadTick((t) => t + 1)
  }

  const columns = [
    { key: 'user', label: 'Chủ sở hữu', render: (s) => (<><div className="fw-semibold">{s.userFullName}</div><div className="av-muted fs-14">{s.userEmail}</div></>) },
    { key: 'planName', label: 'Gói', render: (s) => s.planName },
    { key: 'status', label: 'Trạng thái', render: (s) => <StatusBadge {...subscriptionStatusMeta(s.status)} /> },
    { key: 'source', label: 'Nguồn', render: (s) => subscriptionSourceLabel(s.source) },
    { key: 'startsAt', label: 'Bắt đầu', render: (s) => formatDateTime(s.startsAt) },
    { key: 'expiresAt', label: 'Hết hạn', render: (s) => formatDateTime(s.expiresAt) },
  ]
  const hasFilter = filters.planId || filters.status || filters.search || filters.from || filters.to

  return (
    <div className="ex-page">
      <PageHeader title="Đăng ký gói" subtitle="Theo dõi gói đang dùng của Chủ sở hữu; tặng, gia hạn hoặc hủy gói." />
      <div className="ad-filters">
        <div className="av-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input type="search" className="av-input" aria-label="Tìm đăng ký" placeholder="Tìm theo tên hoặc email..." value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <select className="av-input" aria-label="Lọc theo gói" value={filters.planId} onChange={(e) => update({ planId: e.target.value })}>
          <option value="">Mọi gói</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="av-input" aria-label="Lọc theo trạng thái đăng ký" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(SUBSCRIPTION_STATUS).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
        </select>
        <input type="date" className="av-input" aria-label="Từ ngày" value={filters.from} max={filters.to || undefined} onChange={(e) => update({ from: e.target.value })} />
        <input type="date" className="av-input" aria-label="Đến ngày" value={filters.to} min={filters.from || undefined} onChange={(e) => update({ to: e.target.value })} />
      </div>
      <DataTable
        columns={columns}
        rows={data.items}
        rowKey="subscriptionId"
        loading={loading}
        error={error}
        onRetry={reload}
        emptyIcon={Package}
        emptyTitle={hasFilter ? 'Không có đăng ký phù hợp' : 'Chưa có đăng ký nào'}
        onRowClick={(s) => navigate(`/admin/subscriptions/${s.userId}`)}
        pagination={{ page: filters.page, pageSize: PAGE_SIZE, total: data.totalCount, onPageChange: (page) => update({ page }) }}
        caption="Danh sách đăng ký gói"
      />
    </div>
  )
}
