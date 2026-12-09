import { useEffect, useState } from 'react'
import { Receipt, Search } from 'lucide-react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import AvModal from '../common/AvModal'
import DataTable from '../common/DataTable'
import StatusBadge from '../common/StatusBadge'
import { dayEndIso, dayStartIso } from '../../utils/adminPayment'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { formatVnd, paymentStatusMeta } from '../../utils/payment'

const PAGE_SIZE = 10
const EMPTY = { status: '', planId: '', search: '', from: '', to: '', page: 1 }

function Row({ label, children }) {
  return (
    <div className="adm-kv-item">
      <span className="adm-kv-label">{label}</span>
      <span className="adm-kv-value">{children ?? '—'}</span>
    </div>
  )
}

/** Tab "Giao dịch": GET /admin/payments (lọc, phân trang phía BE) + chi tiết GET /admin/payments/{id}. */
export default function AdminPaymentsPanel({ plans }) {
  const [filters, setFilters] = useState(EMPTY)
  const [text, setText] = useState('')
  const [data, setData] = useState({ items: [], totalCount: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [detail, setDetail] = useState(null) // { loading, item, error }

  const update = (changes) => {
    setLoading(true)
    setFilters((f) => ({ ...f, page: 1, ...changes }))
  }

  // Gõ xong ~0,3 giây mới tìm để không gọi BE theo từng phím.
  useEffect(() => {
    if (text.trim() === filters.search) return undefined
    const timer = setTimeout(() => update({ search: text.trim() }), 300)
    return () => clearTimeout(timer)
  }, [text, filters.search])

  useEffect(() => {
    const controller = new AbortController()
    adminPaymentApi
      .listPayments({ status: filters.status, planId: filters.planId, search: filters.search, from: dayStartIso(filters.from), to: dayEndIso(filters.to), page: filters.page, pageSize: PAGE_SIZE }, controller.signal)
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

  const open = async (row) => {
    setDetail({ loading: true, item: row, error: '' })
    try {
      setDetail({ loading: false, item: await adminPaymentApi.getPayment(row.transactionId), error: '' })
    } catch (err) {
      setDetail({ loading: false, item: row, error: translateApiError(err) })
    }
  }

  const columns = [
    { key: 'createdAt', label: 'Thời điểm', render: (t) => formatDateTime(t.createdAt) },
    { key: 'user', label: 'Chủ sở hữu', render: (t) => (<><div className="fw-semibold">{t.userFullName}</div><div className="av-muted fs-14">{t.userEmail}</div></>) },
    { key: 'planName', label: 'Gói', render: (t) => t.planName ?? '—' },
    { key: 'amount', label: 'Số tiền', render: (t) => formatVnd(t.amount) },
    { key: 'status', label: 'Trạng thái', render: (t) => <StatusBadge {...paymentStatusMeta(t.status)} /> },
    { key: 'txnRef', label: 'Mã tham chiếu', render: (t) => <span className="av-mono fs-13">{t.txnRef ?? `#${t.transactionId}`}</span> },
  ]
  const hasFilter = filters.status || filters.planId || filters.search || filters.from || filters.to
  const item = detail?.item

  return (
    <div>
      <div className="ad-filters">
        <div className="av-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input type="search" className="av-input" aria-label="Tìm giao dịch" placeholder="Tìm theo tên, email hoặc mã giao dịch..." value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <select className="av-input" aria-label="Lọc theo trạng thái giao dịch" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
          <option value="">Mọi trạng thái</option>
          {['Success', 'Pending', 'Failed'].map((s) => <option key={s} value={s}>{paymentStatusMeta(s).label}</option>)}
        </select>
        <select className="av-input" aria-label="Lọc theo gói" value={filters.planId} onChange={(e) => update({ planId: e.target.value })}>
          <option value="">Mọi gói</option>
          {(plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="date" className="av-input" aria-label="Từ ngày" value={filters.from} max={filters.to || undefined} onChange={(e) => update({ from: e.target.value })} />
        <input type="date" className="av-input" aria-label="Đến ngày" value={filters.to} min={filters.from || undefined} onChange={(e) => update({ to: e.target.value })} />
      </div>

      <DataTable
        columns={columns}
        rows={data.items}
        rowKey="transactionId"
        loading={loading}
        error={error}
        onRetry={reload}
        emptyIcon={Receipt}
        emptyTitle={hasFilter ? 'Không có giao dịch phù hợp' : 'Chưa có giao dịch'}
        onRowClick={open}
        pagination={{ page: filters.page, pageSize: PAGE_SIZE, total: data.totalCount, onPageChange: (page) => update({ page }) }}
        caption="Danh sách giao dịch thanh toán"
      />

      <AvModal show={Boolean(detail)} onHide={() => setDetail(null)} title="Chi tiết giao dịch" subtitle={item ? `#${item.transactionId}` : undefined}>
        {detail && (
          <div className="adm-kv-list">
            {detail.error && <p className="text-danger">{detail.error}</p>}
            <Row label="Chủ sở hữu">{item.userFullName} ({item.userEmail})</Row>
            <Row label="Gói">{item.planName}</Row>
            <Row label="Số tiền">{formatVnd(item.amount)}</Row>
            <Row label="Trạng thái"><StatusBadge {...paymentStatusMeta(item.status)} /></Row>
            <Row label="Tạo lúc">{formatDateTime(item.createdAt)}</Row>
            <Row label="Thanh toán lúc">{item.paidAt ? formatDateTime(item.paidAt) : null}</Row>
            <Row label="Mã tham chiếu (TxnRef)"><span className="av-mono">{item.txnRef}</span></Row>
            <Row label="Mã giao dịch VNPay"><span className="av-mono">{item.vnpTransactionNo}</span></Row>
            <Row label="Ngân hàng">{item.bankCode}</Row>
            <Row label="Mã phản hồi">{item.responseCode}{item.transactionStatus ? ` / ${item.transactionStatus}` : ''}</Row>
            {item.failureReason && <Row label="Lý do thất bại">{item.failureReason}</Row>}
            {item.confirmedBy && <Row label="Xác nhận bởi">{item.confirmedBy}</Row>}
          </div>
        )}
      </AvModal>
    </div>
  )
}
