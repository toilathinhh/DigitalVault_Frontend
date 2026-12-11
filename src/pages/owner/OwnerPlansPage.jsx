import { useEffect, useState } from 'react'
import { CreditCard, Receipt } from 'lucide-react'
import * as paymentApi from '../../callapi/paymentApi'
import Alert from '../../components/common/Alert'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { formatDuration, formatStorage, formatVnd, hasPaymentNumber, isFreePlan, paymentStatusMeta, redirectTo, usagePercent } from '../../utils/payment'
import '../../styles/executor.css'
import '../../styles/payment.css'
import { USE_MOCK } from '../../utils/env'

const PAGE_SIZE = 10

function UsageBar({ label, used, max, format }) {
  const pct = usagePercent(used, max)
  return (
    <div>
      <div className="pay-usage-label">
        <span>{label}</span>
        <strong>{hasPaymentNumber(used) ? format(used) : 'Chưa có dữ liệu'} / {hasPaymentNumber(max) ? format(max) : 'Chưa có dữ liệu'}</strong>
      </div>
      {pct !== null && <div className={`pay-bar ${pct >= 100 ? 'is-full' : pct >= 80 ? 'is-high' : ''}`.trim()} role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>}
    </div>
  )
}

/** /owner/plans — gói đang dùng, danh sách gói, thanh toán VNPay và lịch sử giao dịch. */
export default function OwnerPlansPage() {
  const [plans, setPlans] = useState(null)
  const [sub, setSub] = useState(null)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [payingId, setPayingId] = useState(null)
  const [payError, setPayError] = useState('')
  const [history, setHistory] = useState({ items: [], totalCount: 0 })
  const [page, setPage] = useState(1)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([paymentApi.listPlans(), paymentApi.getMySubscription()])
      .then(([planList, mine]) => {
        if (cancelled) return
        if (!Array.isArray(planList)) throw new Error('Dữ liệu danh sách gói chưa hợp lệ.')
        setPlans(planList)
        setSub(mine)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(translateApiError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadTick])

  useEffect(() => {
    let cancelled = false
    paymentApi.listPayments({ page, pageSize: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return
        if (!Array.isArray(res?.items) || !Number.isInteger(res.totalCount) || res.totalCount < 0) throw new Error('Dữ liệu lịch sử thanh toán chưa hợp lệ.')
        setHistory({ items: res.items, totalCount: res.totalCount })
        setHistoryError('')
      })
      .catch((err) => {
        if (!cancelled) setHistoryError(translateApiError(err))
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page, reloadTick])

  const reload = () => {
    setHistoryLoading(true)
    setReloadTick((t) => t + 1)
  }

  const pay = async (plan) => {
    if (!Number.isInteger(plan?.id) || plan.id <= 0 || !hasPaymentNumber(plan.price) || plan.price <= 0) {
      setPayError('Thông tin gói chưa đầy đủ. Vui lòng tải lại trước khi thanh toán.')
      return
    }
    setPayingId(plan.id)
    setPayError('')
    try {
      const payment = await paymentApi.createVnPayPayment(plan.id, { returnUrl: paymentApi.currentReturnUrl() })
      redirectTo(payment.paymentUrl)
    } catch (err) {
      setPayError(translateApiError(err))
      setPayingId(null)
    }
  }

  const columns = [
    { key: 'createdAt', label: 'Thời điểm', render: (t) => formatDateTime(t.createdAt) },
    { key: 'planName', label: 'Gói', render: (t) => t.planName ?? '—' },
    { key: 'amount', label: 'Số tiền', render: (t) => formatVnd(t.amount) },
    { key: 'status', label: 'Trạng thái', render: (t) => <StatusBadge {...paymentStatusMeta(t.status)} /> },
    { key: 'transactionCode', label: 'Mã giao dịch', render: (t) => <span className="av-mono">{t.transactionCode ?? `#${t.transactionId}`}</span> },
    { key: 'bankCode', label: 'Ngân hàng', render: (t) => t.bankCode ?? '—' },
    { key: 'failureReason', label: 'Ghi chú', render: (t) => (t.status === 'Failed' ? 'Giao dịch không thành công' : '—') },
  ]

  return (
    <div className="ex-page">
      <PageHeader title="Gói dịch vụ" subtitle="Gói đang dùng, nâng cấp qua VNPay và lịch sử thanh toán." />
      {USE_MOCK && <p className="own-note" role="status">CHẾ ĐỘ MÔ PHỎNG · Gói và giao dịch không phải dữ liệu thanh toán thật.</p>}{error && <Alert>{error}</Alert>}

      {sub && (
        <section className="av-panel" aria-labelledby="pay-current-title">
          <div className="ex-section-head mb-0">
            <div>
              <h2 id="pay-current-title" className="ex-panel-title mb-1">Gói hiện tại: {sub.planName}</h2>
              <p className="av-muted fs-14 mb-0">
                {sub.isFree === true ? 'Gói miễn phí, không giới hạn thời gian.' : sub.endDate ? `Hiệu lực đến ${formatDateTime(sub.endDate)}.` : 'Chưa có dữ liệu thời hạn gói.'}
              </p>
            </div>
            <StatusBadge {...(sub.isFree === true ? { label: 'Miễn phí', tone: 'neutral' } : sub.endDate ? { label: 'Có thời hạn', tone: 'info' } : { label: 'Chưa có dữ liệu thời hạn', tone: 'neutral' })} />
          </div>
          <div className="pay-usage">
            <UsageBar label="Số kho" used={sub.usage?.vaultCount} max={sub.maxVaults} format={(n) => n} />
            <UsageBar label="Dung lượng" used={sub.usage?.storageUsedBytes} max={sub.maxStorageBytes} format={formatStorage} />
          </div>
        </section>
      )}

      <section className="ex-section mt-4" aria-labelledby="pay-plans-title">
        <div className="ex-section-head">
          <h2 id="pay-plans-title">Các gói dịch vụ</h2>
        </div>
        <Alert>{payError}</Alert>
        {!plans && !error ? <DataTable columns={[]} loading /> : (
          <div className="pay-plan-grid">
            {plans?.length === 0 && <p>Chưa có gói dịch vụ được cung cấp.</p>}{(plans ?? []).map((plan) => {
              const current = sub?.planId === plan.id
              const free = isFreePlan(plan)
              return (
                <article key={plan.id} className={`av-panel pay-plan ${current ? 'is-current' : ''}`.trim()} aria-label={`Gói ${plan.name}`}>
                  <div className="pay-plan-head">
                    <h3 className="pay-plan-name">{plan.name}</h3>
                    {current && <StatusBadge label="Gói hiện tại" tone="info" dot={false} />}
                  </div>
                  <div className="pay-price">
                    {free ? 'Miễn phí' : formatVnd(plan.price)}
                    {!free && hasPaymentNumber(plan.price) && <small> / {formatDuration(plan.durationDays)}</small>}
                  </div>
                  <ul className="pay-limits">
                    <li>Tối đa {hasPaymentNumber(plan.maxVaults) ? `${plan.maxVaults} kho` : 'Chưa có dữ liệu'}</li>
                    <li>Dung lượng {formatStorage(plan.maxStorageBytes)}</li>
                  </ul>
                  {!free && hasPaymentNumber(plan.price) && Number.isInteger(plan.id) && plan.id > 0 && (
                    <button
                      type="button"
                      className="av-btn is-sm"
                      onClick={() => pay(plan)}
                      disabled={payingId !== null}
                      aria-label={`Thanh toán gói ${plan.name} qua VNPay`}
                    >
                      <CreditCard size={16} aria-hidden="true" /> {payingId === plan.id ? 'Đang chuyển sang VNPay...' : current ? 'Gia hạn qua VNPay' : 'Thanh toán qua VNPay'}
                    </button>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </section>

      <section className="ex-section" aria-labelledby="pay-history-title">
        <div className="ex-section-head">
          <h2 id="pay-history-title">Lịch sử thanh toán</h2>
          <button type="button" className="av-ghost-btn is-sm" onClick={reload}>Làm mới</button>
        </div>
        <DataTable
          columns={columns}
          rows={history.items}
          rowKey="transactionId"
          loading={historyLoading}
          error={historyError}
          onRetry={reload}
          emptyIcon={Receipt}
          emptyTitle="Chưa có giao dịch nào"
          pagination={{ page, pageSize: PAGE_SIZE, total: history.totalCount, onPageChange: (p) => { setHistoryLoading(true); setPage(p) } }}
          caption="Lịch sử thanh toán"
        />
      </section>
    </div>
  )
}
